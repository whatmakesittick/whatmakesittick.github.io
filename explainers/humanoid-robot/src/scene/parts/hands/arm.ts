import {
  BufferAttribute,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import type { AssemblyState, JointId, Side } from '../../../ids';
import type { FigureMount, RobotView } from '../robot/kit';
import { cableSet } from './cables';
import type { ForearmGeometries } from './forearm';
import type { HandSources } from './hand';
import type { ForearmActuator } from './layout';
import {
  CABLE_PULLEY_RADIUS_M,
  CABLES_PER_DIGIT,
  FERRULE,
  FOREARM_ACTUATORS,
  WRIST_LEVERS,
} from './layout';
import type { FadeMaterial, HandMaterials, ToneMaterial } from './materials';
import { DIGITS, HAND_BONE, handSegments, relativeMatrices } from './rig';
import type { SkinSource } from './skin';
import { passLabelsThrough, skinned } from './skin';

export interface ArmShared {
  readonly forearm: ForearmGeometries;
  readonly hand: HandSources;
  readonly rod: BufferGeometry;
  readonly ferrule: BufferGeometry;
  readonly materials: HandMaterials;
  readonly tones: { readonly rotary: ToneMaterial; readonly linear: ToneMaterial };
  readonly fades: { readonly shell: FadeMaterial; readonly covers: FadeMaterial };
}

export interface Arm {
  readonly forearm: Group;
  readonly hand: Group;
  setState(state: AssemblyState, robot: RobotView): void;
  setGlow(inflate: number, tone: Color, strength: number): void;
}

const CURLS = ['Base', 'Mid', 'Tip'] as const;
const FULL_CURL_RAD = (90 + 100 + 80) * (Math.PI / 180);
const LINK_RADIUS = 0.0016;
const CABLE_COUNT = FOREARM_ACTUATORS.filter(({ cable }) => cable >= 0).length;
const up = new Vector3(0, 1, 0);
const from = new Vector3();
const to = new Vector3();
const lever = new Vector3();
const middle = new Vector3();
const direction = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();
const instance = new Matrix4();
const BONE_TOLERANCE = 1e-5;
const glowTone = new Color();

function setRod(mesh: InstancedMesh, i: number, a: Vector3, b: Vector3, radius: number): void {
  direction.subVectors(b, a);
  const length = Math.max(direction.length(), 1e-4);
  rotation.setFromUnitVectors(up, direction.divideScalar(length));
  middle.addVectors(a, b).multiplyScalar(0.5);
  mesh.setMatrixAt(i, instance.compose(middle, rotation, scale.set(radius, length, radius)));
}

function nearlyEqual(a: Matrix4, b: Matrix4): boolean {
  return a.elements.every((value, i) => Math.abs(value - b.elements[i]) < BONE_TOLERANCE);
}

function mirrored(side: Side): Group {
  const group = new Group();
  if (side === 'left') group.scale.x = -1;
  return group;
}

export function mountArm(
  figure: FigureMount,
  side: Side,
  shared: ArmShared,
  track: (geometry: BufferGeometry) => void,
): Arm {
  const { materials: m, forearm: g, hand: h, tones, fades } = shared;
  const forearm = mirrored(side);
  const hand = mirrored(side);
  figure.segment(`${side}Forearm`).add(forearm);
  figure.segment(`${side}Hand`).add(hand);
  const covers = new Mesh<BufferGeometry, Material>(g.covers, fades.covers.material);
  const rotary = new Mesh<BufferGeometry, Material>(g.wristRotary, tones.rotary.material);
  const linear = new Mesh<BufferGeometry, Material>(g.wristLinear, tones.linear.material);
  const rods = new InstancedMesh(shared.rod, m.rods, FOREARM_ACTUATORS.length + 2);
  const ferrules = new InstancedMesh(shared.ferrule, m.ferrules, CABLE_COUNT);
  const cables = cableSet();
  const cableMesh = new Mesh<BufferGeometry, Material>(cables.geometry, m.cable);
  [rods, ferrules, cableMesh].forEach((mesh) => (mesh.frustumCulled = false));
  forearm.add(
    new Mesh(g.aluminium, m.frame),
    new Mesh(g.anodised, m.anodised),
    covers,
    rotary,
    linear,
    rods,
    ferrules,
    cableMesh,
  );
  const skins = (
    [
      [h.cover, m.satin],
      [h.pads, m.padGlow],
      [h.shell, fades.shell.material],
      [h.link, m.link],
      [h.aluminium, m.joints],
      [h.satin, m.satin],
      [h.pads, m.pads],
    ] as const
  ).map(([source, material]: readonly [SkinSource, Material]) => {
    const skin = skinned(source);
    track(skin.geometry);
    return { ...skin, mesh: new Mesh<BufferGeometry, Material>(skin.geometry, material) };
  });
  track(cables.geometry);
  skins.forEach(({ mesh }) => passLabelsThrough(mesh.material));
  hand.add(...skins.map(({ mesh }) => mesh));
  const [palmCover, glow, shell] = skins;
  const glowColors = new BufferAttribute(new Float32Array(h.pads.positions.length), 3);
  glow.geometry.setAttribute('color', glowColors);
  glow.mesh.visible = false;
  glow.mesh.renderOrder = 2;
  const segments = handSegments(side);
  const handBones = segments.map(() => new Matrix4());
  const lastBones = segments.map(() => new Matrix4());
  let pose = 0;
  const forearmBones = segments.map(() => new Matrix4());
  const travel = DIGITS.map(() => 0);
  const tension = DIGITS.map(() => 0);
  let glowInflate = 0;
  const angle = (robot: RobotView, name: string) =>
    robot.pose.joints[`${side}${name}` as JointId] ?? 0;
  const pullOf = (a: ForearmActuator, robot: RobotView): number => {
    if (a.cable >= 0) return travel[Math.floor(a.cable / CABLES_PER_DIGIT)];
    return a.joint && a.gain ? a.gain * angle(robot, a.joint) : 0;
  };

  function placeRods(robot: RobotView): void {
    let ferrule = 0;
    FOREARM_ACTUATORS.forEach((a, i) => {
      const tip = a.rest + pullOf(a, robot);
      setRod(rods, i, from.set(a.x, a.bottom, a.z), to.set(a.x, tip, a.z), a.rod);
      if (a.lever !== undefined) {
        lever.set(...WRIST_LEVERS[a.lever]).applyMatrix4(forearmBones[HAND_BONE]);
        setRod(rods, FOREARM_ACTUATORS.length + a.lever, to, lever, LINK_RADIUS);
      }
      if (a.cable >= 0) {
        from.set(a.x, tip - FERRULE.length, a.z);
        setRod(ferrules, ferrule++, to, from, FERRULE.radius);
      }
    });
    rods.instanceMatrix.needsUpdate = ferrules.instanceMatrix.needsUpdate = true;
  }

  return {
    forearm,
    hand,
    setState(state, robot) {
      relativeMatrices(robot.skeleton, side, `${side}Hand`, segments, handBones);
      if (!handBones.every((bone, i) => nearlyEqual(bone, lastBones[i]))) {
        pose += 1;
        handBones.forEach((bone, i) => lastBones[i].copy(bone));
      }
      relativeMatrices(robot.skeleton, side, `${side}Forearm`, segments, forearmBones);
      DIGITS.forEach((digit, d) => {
        const curl = CURLS.reduce((sum, c) => sum + angle(robot, `${digit}${c}`), 0);
        travel[d] = CABLE_PULLEY_RADIUS_M * curl;
        tension[d] = Math.min(1, curl / FULL_CURL_RAD);
      });
      skins.slice(3).forEach((skin) => skin.apply(handBones, pose));
      palmCover.apply(handBones, pose);
      shell.mesh.visible = fades.shell.visibleAt(robot.shell);
      if (shell.mesh.visible) shell.apply(handBones, pose);
      if (glow.mesh.visible) glow.apply(handBones, pose, glowInflate);
      placeRods(robot);
      cables.update(forearmBones, travel, tension, m.cableTones);
      const open = state.view.cables;
      covers.material = open ? m.glass : fades.covers.material;
      covers.visible = open || fades.covers.visibleAt(robot.shell);
      palmCover.mesh.material = open ? m.palmGlass : m.satin;
      cableMesh.material = open ? m.cableLit : m.cable;
      rotary.material = state.focus === 'linear' ? m.grey : tones.rotary.material;
      linear.material = state.focus === 'rotary' ? m.grey : tones.linear.material;
    },
    setGlow(inflate, tone, strength) {
      glow.mesh.visible = strength > 0;
      if (!glow.mesh.visible) return;
      glowInflate = inflate;
      glow.apply(handBones, pose, inflate);
      glowTone.copy(tone).multiplyScalar(strength);
      for (let i = 0; i < glowColors.count; i++) glowTone.toArray(glowColors.array, i * 3);
      glowColors.needsUpdate = true;
    },
  };
}
