import { BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, Color, Material } from 'three';
import type { AssemblyState, JointId, Point, Side } from '../../../ids';
import type { FigureMount, RobotView } from '../robot/kit';
import { CableSet } from './cables';
import type { ForearmGeometries } from './forearm';
import type { HandSources } from './hand';
import type { ForearmActuator } from './layout';
import {
  CABLE_PULLEY_RADIUS_M,
  CABLES_PER_DIGIT,
  FERRULE,
  FOREARM_ACTUATORS,
  ROD_RADIUS,
  WRIST_LEVERS,
  WRIST_TRAVEL_PER_RAD,
} from './layout';
import type { FadeMaterial, HandMaterials, ToneMaterial } from './materials';
import { DIGITS, HAND_BONE, handSegments, relativeMatrices } from './rig';
import { SkinnedGeometry } from './skin';

export interface ArmShared {
  readonly forearm: ForearmGeometries;
  readonly hand: HandSources;
  readonly unitRod: BufferGeometry;
  readonly unitFerrule: BufferGeometry;
  readonly materials: HandMaterials;
  readonly tones: { readonly rotary: ToneMaterial; readonly linear: ToneMaterial };
  readonly fades: { readonly shell: FadeMaterial; readonly covers: FadeMaterial };
}

const CURLS = ['Base', 'Mid', 'Tip'] as const;
const FULL_CURL_RAD = (90 + 100 + 80) * (Math.PI / 180);
const LINK_RADIUS = 0.0016;
const WRIST_ROD_RADIUS = 0.0024;
const CABLE_ACTUATORS = FOREARM_ACTUATORS.filter(({ cable }) => cable >= 0);
const up = new Vector3(0, 1, 0);
const from = new Vector3();
const to = new Vector3();
const direction = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();
const instance = new Matrix4();

export interface Arm {
  readonly forearm: Group;
  readonly hand: Group;
  readonly glow: Mesh;
  setState(state: AssemblyState, robot: RobotView): void;
  setGlow(inflate: number, tone: Color | null, strength: number): void;
}

function setRod(mesh: InstancedMesh, i: number, a: Point, b: Point, radius: number): void {
  from.set(...a);
  to.set(...b);
  direction.subVectors(to, from);
  const length = Math.max(direction.length(), 1e-4);
  rotation.setFromUnitVectors(up, direction.divideScalar(length));
  instance.compose(from.add(to).multiplyScalar(0.5), rotation, scale.set(radius, length, radius));
  mesh.setMatrixAt(i, instance);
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
  const { materials: m, forearm: g, tones } = shared;
  const forearm = mirrored(side);
  const hand = mirrored(side);
  figure.segment(`${side}Forearm`).add(forearm);
  figure.segment(`${side}Hand`).add(hand);
  const { fades } = shared;
  const covers: Mesh<BufferGeometry, Material> = new Mesh(g.covers, fades.covers.material);
  const rotary: Mesh<BufferGeometry, Material> = new Mesh(g.wristRotary, tones.rotary.material);
  const linear: Mesh<BufferGeometry, Material> = new Mesh(g.wristLinear, tones.linear.material);
  const rods = new InstancedMesh(shared.unitRod, m.rods, FOREARM_ACTUATORS.length + 2);
  const ferrules = new InstancedMesh(shared.unitFerrule, m.ferrules, CABLE_ACTUATORS.length);
  const cables = new CableSet();
  const cableMesh = new Mesh(cables.geometry, m.cable);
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
  const skins = {
    link: new SkinnedGeometry(shared.hand.link),
    joints: new SkinnedGeometry(shared.hand.aluminium),
    satin: new SkinnedGeometry(shared.hand.satin),
    pads: new SkinnedGeometry(shared.hand.pads),
    cover: new SkinnedGeometry(shared.hand.cover),
    glow: new SkinnedGeometry(shared.hand.pads),
    shell: new SkinnedGeometry(shared.hand.shell),
  };
  Object.values(skins).forEach((skin) => track(skin.geometry));
  track(cables.geometry);
  const glowColors = new BufferAttribute(new Float32Array(skins.glow.vertexCount * 3), 3);
  skins.glow.geometry.setAttribute('color', glowColors);
  const palmCover = new Mesh(skins.cover.geometry, m.palmCover);
  const glow = new Mesh(skins.glow.geometry, m.padGlow);
  const shell = new Mesh(skins.shell.geometry, fades.shell.material);
  glow.visible = false;
  glow.renderOrder = 2;
  hand.add(
    new Mesh(skins.link.geometry, m.link),
    new Mesh(skins.joints.geometry, m.joints),
    new Mesh(skins.satin.geometry, m.satin),
    new Mesh(skins.pads.geometry, m.pads),
    palmCover,
    glow,
    shell,
  );
  const segments = handSegments(side);
  const handBones = segments.map(() => new Matrix4());
  const forearmBones = segments.map(() => new Matrix4());
  const travel = DIGITS.map(() => 0);
  const tension = DIGITS.map(() => 0);
  let glowInflate = 0;
  const angle = (robot: RobotView, name: string) =>
    robot.pose.joints[`${side}${name}` as JointId] ?? 0;
  const pullOf = (a: ForearmActuator, robot: RobotView): number => {
    if (a.cable >= 0) return travel[Math.floor(a.cable / CABLES_PER_DIGIT)];
    if (a.role === 'thumbSwing') return CABLE_PULLEY_RADIUS_M * angle(robot, 'ThumbSwing');
    if (a.role === 'wristPitch') return -WRIST_TRAVEL_PER_RAD * angle(robot, 'WristPitch');
    if (a.role === 'wristYaw') return -WRIST_TRAVEL_PER_RAD * angle(robot, 'WristYaw');
    return 0;
  };

  function placeRods(robot: RobotView): void {
    FOREARM_ACTUATORS.forEach((a, i) => {
      const pull = pullOf(a, robot);
      const tip: Point = [a.x, a.bottom - a.rodRest + pull, a.z];
      const wrist = a.role === 'wristPitch' || a.role === 'wristYaw';
      setRod(rods, i, [a.x, a.bottom, a.z], tip, wrist ? WRIST_ROD_RADIUS : ROD_RADIUS);
      const lever = a.role === 'wristPitch' ? 0 : a.role === 'wristYaw' ? 1 : -1;
      if (lever >= 0) {
        to.set(...WRIST_LEVERS[lever]).applyMatrix4(forearmBones[HAND_BONE]);
        setRod(rods, FOREARM_ACTUATORS.length + lever, tip, [to.x, to.y, to.z], LINK_RADIUS);
      }
      if (a.cable >= 0) {
        const at = CABLE_ACTUATORS.indexOf(a);
        const end = a.bottom - a.rodRest + pull;
        setRod(ferrules, at, [a.x, end, a.z], [a.x, end - FERRULE.length, a.z], FERRULE.radius);
      }
    });
    rods.instanceMatrix.needsUpdate = true;
    ferrules.instanceMatrix.needsUpdate = true;
  }

  return {
    forearm,
    hand,
    glow,
    setState(state, robot) {
      relativeMatrices(robot.skeleton, side, `${side}Hand`, segments, handBones);
      relativeMatrices(robot.skeleton, side, `${side}Forearm`, segments, forearmBones);
      DIGITS.forEach((digit, d) => {
        const curl = CURLS.reduce((sum, c) => sum + angle(robot, `${digit}${c}`), 0);
        travel[d] = CABLE_PULLEY_RADIUS_M * curl;
        tension[d] = Math.min(1, curl / FULL_CURL_RAD);
      });
      skins.link.apply(handBones);
      skins.joints.apply(handBones);
      skins.satin.apply(handBones);
      skins.pads.apply(handBones);
      skins.cover.apply(handBones);
      shell.visible = fades.shell.visibleAt(robot.shell);
      if (shell.visible) skins.shell.apply(handBones);
      if (glow.visible) skins.glow.apply(handBones, glowInflate);
      placeRods(robot);
      cables.update(forearmBones, travel, tension, m.cableTones);
      const open = state.view.cables;
      covers.material = open ? m.glass : fades.covers.material;
      covers.visible = open || fades.covers.visibleAt(robot.shell);
      palmCover.material = open ? m.palmGlass : m.palmCover;
      cableMesh.material = open ? m.cableLit : m.cable;
      const focus = state.focus;
      rotary.material = focus === 'linear' ? m.grey : tones.rotary.material;
      linear.material = focus === 'rotary' ? m.grey : tones.linear.material;
    },
    setGlow(inflate, tone, strength) {
      glow.visible = tone !== null && strength > 0;
      if (!glow.visible || !tone) return;
      glowInflate = inflate;
      skins.glow.apply(handBones, inflate);
      const colors = glowColors.array as Float32Array;
      for (let i = 0; i < colors.length; i += 3) {
        colors[i] = tone.r * strength;
        colors[i + 1] = tone.g * strength;
        colors[i + 2] = tone.b * strength;
      }
      glowColors.needsUpdate = true;
    },
  };
}
