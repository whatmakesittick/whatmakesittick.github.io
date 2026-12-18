import {
  AdditiveBlending,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import type { BufferGeometry, InstancedMesh, Material } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../../ids';
import { CUT, FACE_CHECK_SPOT, PEOPLE_SPOTS, PERSON_POSE_IDS, SHIELD } from '../../../model/layout';
import type { PersonPose, PersonSpot } from '../../../model/layout';
import { THEME } from '../../../theme';
import { instancedOf, meshOf, merged, owned } from '../context';
import type { PartContext } from '../context';
import { hash, rgb, rod, shade, slab, tint } from './geometry';
import type { Rgb, Xyz } from './geometry';

interface PoseAngles {
  torso: number;
  drop: number;
  thighs: readonly [number, number];
  knees: readonly [number, number];
  arms: readonly [number, number];
  elbows: readonly [number, number];
}

const POSES: Readonly<Record<PersonPose, PoseAngles>> = {
  stand: {
    torso: 0.04,
    drop: 0,
    thighs: [0.02, -0.02],
    knees: [0.05, 0.05],
    arms: [0.08, -0.05],
    elbows: [0.25, 0.2],
  },
  walk: {
    torso: 0.08,
    drop: 0.03,
    thighs: [0.38, -0.3],
    knees: [0.15, 0.5],
    arms: [-0.35, 0.4],
    elbows: [0.3, 0.45],
  },
  bend: {
    torso: 0.85,
    drop: 0.16,
    thighs: [0.45, 0.55],
    knees: [0.75, 0.85],
    arms: [0.55, 0.85],
    elbows: [0.4, 0.6],
  },
  lean: {
    torso: 0.32,
    drop: 0.02,
    thighs: [0.1, -0.25],
    knees: [0.1, 0.05],
    arms: [1.05, 1.15],
    elbows: [0.2, 0.25],
  },
};

const HIP_Y = 0.93;
const SEGMENT = {
  thigh: 0.45,
  shin: 0.45,
  torso: 0.5,
  neck: 0.58,
  upper: 0.3,
  fore: 0.28,
} as const;
const SUIT = rgb('#2f4f86');
const BAND = rgb('#e4e8d2');
const SKIN = rgb('#c4946f');
const HAT = rgb('#f0c02c');
const BOOT = rgb('#2a2622');
const LAMP_LOCAL = new Vector3(0, 0.25, 0.14);
const BEAM_LENGTH_M = 2.6;
const BEAM_PITCH = 0.3;
const GLOW_PER_M = 0.06;
const GLOW_RANGE = [0.6, 6] as const;
const SPOT_M = 0.62;
const SPOT_SHARE = 0.55;

function swing(origin: Xyz, angle: number, length: number): Xyz {
  return [origin[0], origin[1] - Math.cos(angle) * length, origin[2] + Math.sin(angle) * length];
}

function glowing(geometry: BufferGeometry, glow: boolean): BufferGeometry {
  const count = geometry.attributes.position.count;
  geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(new Array(count).fill([glow ? 0.75 : 0.25, 0.5]).flat(), 2),
  );
  return geometry;
}

function limb(from: Xyz, to: Xyz, radius: number, color: Rgb, bandAt?: number): BufferGeometry[] {
  const parts = [glowing(rod(from, to, radius, color), false)];
  if (bandAt !== undefined) {
    const at = (i: number): number => from[i] + (to[i] - from[i]) * bandAt;
    const next = (i: number): number => from[i] + (to[i] - from[i]) * (bandAt + 0.12);
    parts.push(
      glowing(rod([at(0), at(1), at(2)], [next(0), next(1), next(2)], radius * 1.08, BAND), true),
    );
  }
  return parts;
}

export function neckOf(pose: PoseAngles): Xyz {
  return [
    0,
    HIP_Y - pose.drop + Math.cos(pose.torso) * SEGMENT.neck,
    Math.sin(pose.torso) * SEGMENT.neck,
  ];
}

function bodyGeometry(pose: PoseAngles): BufferGeometry {
  const hip: Xyz = [0, HIP_Y - pose.drop, 0];
  const parts: BufferGeometry[] = [];
  [-1, 1].forEach((side, i) => {
    const joint: Xyz = [side * 0.1, hip[1], 0];
    const knee = swing(joint, pose.thighs[i], SEGMENT.thigh);
    const ankle = swing(knee, pose.thighs[i] - pose.knees[i], SEGMENT.shin);
    parts.push(...limb(joint, knee, 0.085, SUIT), ...limb(knee, ankle, 0.07, SUIT, 0.45));
    parts.push(
      glowing(
        slab([ankle[0] - 0.06, 0, ankle[2] - 0.08], [ankle[0] + 0.06, 0.1, ankle[2] + 0.18], BOOT),
        false,
      ),
    );
    const shoulder: Xyz = [
      side * 0.21,
      hip[1] + Math.cos(pose.torso) * 0.47,
      Math.sin(pose.torso) * 0.47,
    ];
    const elbow = swing(shoulder, pose.arms[i], SEGMENT.upper);
    const hand = swing(elbow, pose.arms[i] + pose.elbows[i], SEGMENT.fore);
    parts.push(...limb(shoulder, elbow, 0.055, SUIT, 0.5), ...limb(elbow, hand, 0.047, SUIT));
    parts.push(glowing(tint(new IcosahedronGeometry(0.05, 0).translate(...hand), SKIN), false));
  });
  const chest = swing(hip, Math.PI - pose.torso, SEGMENT.torso);
  parts.push(...limb(hip, chest, 0.16, SUIT, 0.3));
  parts.push(
    glowing(
      rod(
        swing(hip, Math.PI - pose.torso, 0.36),
        swing(hip, Math.PI - pose.torso, 0.42),
        0.168,
        BAND,
        8,
      ),
      true,
    ),
  );
  return merged(parts);
}

function headGeometry(): BufferGeometry {
  const parts = [
    tint(new CylinderGeometry(0.045, 0.05, 0.1, 6).translate(0, 0.04, 0), SKIN),
    tint(new IcosahedronGeometry(0.105, 1).scale(0.9, 1.05, 1).translate(0, 0.16, 0.01), SKIN),
    tint(new SphereGeometry(0.125, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.2, 0), HAT),
    tint(new CylinderGeometry(0.15, 0.15, 0.015, 10).translate(0, 0.2, 0.02), HAT),
  ];
  return merged(parts.map((part) => glowing(part, false)));
}

interface Floor {
  y: number;
  x: readonly [number, number];
  z: readonly [number, number];
}

const FLOORS: readonly Floor[] = [
  { y: -6, x: [-2.4, 2.4], z: [-140, -17.8] },
  { y: -1.5, x: [2.6, 5.4], z: [-40, -16.5] },
  { y: -1.5, x: [-5.4, -2.6], z: [-40, -16.5] },
  { y: 0.9, x: [-0.9, 5.3], z: [-128, -40] },
  { y: -2.6, x: [3.4, 5.8], z: [-128, -40] },
  { y: -2.6, x: [-5.8, -3.4], z: [-128, -40] },
];
const FLOOR_MARGIN_M = 0.3;
const CHAMBER_RADIUS = SHIELD.outerDiameter / 2 - SHIELD.thickness;

function onFloor(at: Vector3, floor: Floor): Vector3 {
  const clamp = (v: number, [lo, hi]: readonly [number, number]): number =>
    Math.min(hi - FLOOR_MARGIN_M, Math.max(lo + FLOOR_MARGIN_M, v));
  return new Vector3(clamp(at.x, floor.x), floor.y, clamp(at.z, floor.z));
}

function standing(spot: PersonSpot): Vector3 {
  const at = new Vector3(...spot.position);
  if (spot.frame !== 'machine') return at;
  if (spot === FACE_CHECK_SPOT) {
    at.y = -Math.sqrt(CHAMBER_RADIUS ** 2 - at.x ** 2);
    return at;
  }
  const options = FLOORS.map((floor) => onFloor(at, floor));
  return options.reduce((best, p) => (p.distanceTo(at) < best.distanceTo(at) ? p : best));
}

function floorCut(spot: PersonSpot, state: AssemblyState): boolean {
  if (state.cut === 'none' || spot === FACE_CHECK_SPOT) return false;
  const at = standing(spot);
  return at.x > CUT.x && at.y > CUT.floorY + 0.01;
}

export interface PeopleUnit {
  root: Group;
  lamp: Group;
  update(state: AssemblyState, portalShown: boolean): void;
  scaleGlow(cameraDistance: number): void;
}

function lampParts(context: PartContext): { lamp: Group; glow: Sprite; lit: Sprite } {
  const glowMaterial = owned(
    context,
    UNDIMMED_GROUP,
    new SpriteMaterial({
      map: context.textures.glow,
      color: THEME.lampWarm,
      blending: AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  );
  const glow = new Sprite(glowMaterial);
  const lit = new Sprite(glowMaterial);
  lit.position.z = SPOT_M;
  const cone = new ConeGeometry(0.6, BEAM_LENGTH_M, 18, 1, true)
    .rotateX(-Math.PI / 2)
    .translate(0, 0, BEAM_LENGTH_M / 2);
  const warm = rgb(THEME.lampWarm, 0.75);
  const beamGeometry = tint(cone, (p) => shade(warm, (1 - p.z / BEAM_LENGTH_M) ** 1.5));
  const beam = meshOf(
    context,
    beamGeometry,
    owned(
      context,
      UNDIMMED_GROUP,
      new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
    ),
  );
  beam.rotation.x = BEAM_PITCH;
  beam.add(lit);
  const lamp = new Group();
  lamp.add(glow, beam);
  return { lamp, glow, lit };
}

export function buildPeople(context: PartContext, material: Material): PeopleUnit {
  const root = new Group();
  const bodies = new Map<PersonPose, InstancedMesh>();
  PERSON_POSE_IDS.forEach((pose) => {
    const count = PEOPLE_SPOTS.filter((spot) => spot.pose === pose).length;
    const mesh = instancedOf(context, bodyGeometry(POSES[pose]), material, Math.max(1, count));
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    bodies.set(pose, mesh);
    root.add(mesh);
  });
  const heads = instancedOf(context, headGeometry(), material, PEOPLE_SPOTS.length);
  heads.instanceMatrix.setUsage(DynamicDrawUsage);
  heads.frustumCulled = false;
  const { lamp, glow, lit } = lampParts(context);
  root.add(heads, lamp);
  const body = new Matrix4();
  const head = new Matrix4();
  const part = new Matrix4();
  const hidden = new Matrix4().makeScale(0, 0, 0);
  const euler = new Euler();
  const rotation = new Quaternion();
  const one = new Vector3(1, 1, 1);

  function placeOf(spot: PersonSpot, index: number, state: AssemblyState): void {
    const t = state.phase + 13 * hash(index + 1);
    const at = standing(spot);
    if (spot.frame === 'portal') at.z += state.run.distance;
    const sway = 0.025 * Math.sin(t * 0.9);
    euler.set(sway * 0.5, (spot.facingDeg * Math.PI) / 180, sway);
    body.compose(at, rotation.setFromEuler(euler), one);
    const pose = POSES[spot.pose];
    euler.set(pose.torso * 0.6, 0.45 * Math.sin(t * 0.37) * Math.sin(t * 0.11 + 1), 0);
    head.multiplyMatrices(
      body,
      part.compose(new Vector3(...neckOf(pose)), rotation.setFromEuler(euler), one),
    );
  }

  return {
    root,
    lamp,
    update(state, portalShown) {
      const used = new Map<PersonPose, number>();
      PEOPLE_SPOTS.forEach((spot, index) => {
        const shown =
          (spot.frame === 'machine' || portalShown) &&
          !floorCut(spot, state) &&
          (!spot.shown || (state.phase >= spot.shown[0] && state.phase <= spot.shown[1]));
        placeOf(spot, index, state);
        const slot = used.get(spot.pose) ?? 0;
        used.set(spot.pose, slot + 1);
        bodies.get(spot.pose)?.setMatrixAt(slot, shown ? body : hidden);
        heads.setMatrixAt(index, shown ? head : hidden);
        if (spot === FACE_CHECK_SPOT) {
          lamp.visible = shown;
          lamp.position.copy(LAMP_LOCAL).applyMatrix4(head);
          lamp.rotation.set(0, (spot.facingDeg * Math.PI) / 180, 0);
        }
      });
      bodies.forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
      heads.instanceMatrix.needsUpdate = true;
    },
    scaleGlow(cameraDistance) {
      const size = Math.min(GLOW_RANGE[1], Math.max(GLOW_RANGE[0], cameraDistance * GLOW_PER_M));
      glow.scale.set(size, size, 1);
      lit.scale.set(size * SPOT_SHARE, size * SPOT_SHARE, 1);
    },
  };
}
