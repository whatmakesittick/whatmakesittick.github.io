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
import { registered, meshOf } from '@core/scene/meshes';
import type { AssemblyState } from '../../../ids';
import { CUT, FACE_CHECK_SPOT, PEOPLE_SPOTS, PERSON_POSE_IDS, SHIELD } from '../../../model/layout';
import type { PersonPose, PersonSpot } from '../../../model/layout';
import { THEME } from '../../../theme';
import { instancedOf, merged } from '../context';
import type { PartContext } from '../context';
import { hash, rgb, rod, shade, slab, tint } from './geometry';
import { LENGTH, TOP } from './pieces';
import type { Rgb, Xyz } from './geometry';

type Pose = readonly number[];

const POSES: Readonly<Record<PersonPose, Pose>> = {
  stand: [0.04, 0, 0.02, -0.02, 0.05, 0.05, 0.08, -0.05, 0.25, 0.2],
  walk: [0.08, 0.03, 0.38, -0.3, 0.15, 0.5, -0.35, 0.4, 0.3, 0.45],
  bend: [0.85, 0.16, 0.45, 0.55, 0.75, 0.85, 0.55, 0.85, 0.4, 0.6],
  lean: [0.32, 0.02, 0.1, -0.25, 0.1, 0.05, 1.05, 1.15, 0.2, 0.25],
};
const HIP_Y = 0.93;
const NECK_M = 0.58;
const SUIT = rgb('#2f4f86');
const BAND = rgb('#e4e8d2');
const SKIN = rgb('#c4946f');
const HAT = rgb('#f0c02c');
const LAMP_LOCAL = new Vector3(0, 0.25, 0.14);
const BEAM_M = 2.6;
const GLOW_RANGE = [0.6, 6] as const;
const FLOORS = [
  [-6, -2.4, 2.4, -140, -17.8],
  [-1.5, 2.6, 5.4, -40, -16.5],
  [-1.5, -5.4, -2.6, -40, -16.5],
  [0.9, -0.9, 5.3, -128, -40],
  [-2.6, 3.4, 5.8, -128, -40],
  [-2.6, -5.8, -3.4, -128, -40],
] as const;
const FLOOR_MARGIN_M = 0.3;
const CHAMBER_RADIUS = SHIELD.outerDiameter / 2 - SHIELD.thickness;

function swing(origin: Xyz, angle: number, length: number): Xyz {
  return [origin[0], origin[1] - Math.cos(angle) * length, origin[2] + Math.sin(angle) * length];
}

function lit(geometry: BufferGeometry, glow = false): BufferGeometry {
  const uv = new Float32Array(geometry.attributes.position.count * 2).fill(glow ? 0.75 : 0.25);
  return geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
}

function limb(from: Xyz, to: Xyz, radius: number, band = -1): BufferGeometry[] {
  const at = (t: number) => from.map((v, i) => v + (to[i] - v) * t) as unknown as Xyz;
  const parts = [lit(rod(from, to, radius, SUIT))];
  if (band >= 0) parts.push(lit(rod(at(band), at(band + 0.12), radius * 1.08, BAND), true));
  return parts;
}

function neckOf(pose: Pose): Xyz {
  return [0, HIP_Y - pose[1] + Math.cos(pose[0]) * NECK_M, Math.sin(pose[0]) * NECK_M];
}

function bodyGeometry(pose: Pose): BufferGeometry {
  const [torso, drop] = pose;
  const hip: Xyz = [0, HIP_Y - drop, 0];
  const parts = [-1, 1].flatMap((side, i) => {
    const knee = swing([side * 0.1, hip[1], 0], pose[2 + i], 0.45);
    const ankle = swing(knee, pose[2 + i] - pose[4 + i], 0.45);
    const shoulder: Xyz = [side * 0.21, hip[1] + Math.cos(torso) * 0.47, Math.sin(torso) * 0.47];
    const elbow = swing(shoulder, pose[6 + i], 0.3);
    const hand = swing(elbow, pose[6 + i] + pose[8 + i], 0.28);
    const boot = slab(
      [ankle[0] - 0.06, 0, ankle[2] - 0.08],
      [ankle[0] + 0.06, 0.1, ankle[2] + 0.18],
      rgb('#2a2622'),
    );
    return [
      ...limb([side * 0.1, hip[1], 0], knee, 0.085),
      ...limb(knee, ankle, 0.07, 0.45),
      ...limb(shoulder, elbow, 0.055, 0.5),
      ...limb(elbow, hand, 0.047),
      lit(boot),
      lit(tint(new IcosahedronGeometry(0.05, 0).translate(...hand), SKIN)),
    ];
  });
  const along = (m: number) => swing(hip, Math.PI - torso, m);
  parts.push(
    ...limb(hip, along(0.5), 0.16, 0.3),
    lit(rod(along(0.36), along(0.42), 0.168, BAND, 8), true),
  );
  return merged(parts);
}

function headGeometry(): BufferGeometry {
  const parts: [BufferGeometry, Rgb][] = [
    [new CylinderGeometry(0.045, 0.05, 0.1, 6).translate(0, 0.04, 0), SKIN],
    [new IcosahedronGeometry(0.105, 0).scale(0.9, 1.05, 1).translate(0, 0.16, 0.01), SKIN],
    [new SphereGeometry(0.125, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.2, 0), HAT],
    [new CylinderGeometry(0.15, 0.15, 0.015, 8).translate(0, 0.2, 0.02), HAT],
  ];
  return merged(parts.map(([part, colour]) => lit(tint(part, colour))));
}

function standing(spot: PersonSpot): Vector3 {
  const at = new Vector3(...spot.position);
  if (spot.frame !== 'machine') return at;
  if (spot === FACE_CHECK_SPOT) return at.setY(-Math.sqrt(CHAMBER_RADIUS ** 2 - at.x ** 2));
  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(hi - FLOOR_MARGIN_M, Math.max(lo + FLOOR_MARGIN_M, v));
  return FLOORS.map(
    ([y, x0, x1, z0, z1]) => new Vector3(clamp(at.x, x0, x1), y, clamp(at.z, z0, z1)),
  ).reduce((best, p) => (p.distanceTo(at) < best.distanceTo(at) ? p : best));
}

function lampParts(context: PartContext) {
  const additive = { blending: AdditiveBlending, depthWrite: false, transparent: true };
  const glowMaterial = new SpriteMaterial({
    map: context.textures.glow,
    color: THEME.lampWarm,
    ...additive,
  });
  const glow = new Sprite(registered(context, UNDIMMED_GROUP, glowMaterial));
  const spot = new Sprite(glowMaterial);
  spot.position.z = 0.62;
  const cone = new ConeGeometry(0.6, BEAM_M, 18, 1, true)
    .rotateX(-Math.PI / 2)
    .translate(0, 0, BEAM_M / 2);
  const warm = rgb(THEME.lampWarm, 0.75);
  const beamMaterial = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, ...additive });
  const beam = meshOf(
    context,
    tint(cone, (p) => shade(warm, (1 - p.z / BEAM_M) ** 1.5)),
    registered(context, UNDIMMED_GROUP, beamMaterial),
  );
  beam.rotation.x = 0.3;
  beam.add(spot);
  const lamp = new Group();
  lamp.add(glow, beam);
  return { lamp, glow, spot };
}

export interface PeopleUnit {
  root: Group;
  update(state: AssemblyState, portalShown: boolean, stretched: boolean): void;
  scaleGlow(cameraDistance: number): void;
}

const RIM_SPOT = new Vector3(-4.5, TOP + 0.09, -1.4);
const RIM_FACING_DEG = 0;
const RAD = Math.PI / 180;

interface Placed {
  readonly spot: PersonSpot;
  readonly base: Vector3;
  readonly pose: InstancedMesh;
  readonly slot: number;
  readonly neck: Vector3;
  readonly seed: number;
  readonly rim: boolean;
}

export function buildPeople(context: PartContext, material: Material): PeopleUnit {
  const instanced = (geometry: BufferGeometry, count: number) => {
    const mesh = instancedOf(context, geometry, material, Math.max(1, count));
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    return mesh;
  };
  const bodies = new Map<PersonPose, InstancedMesh>(
    PERSON_POSE_IDS.map((pose) => [
      pose,
      instanced(
        bodyGeometry(POSES[pose]),
        PEOPLE_SPOTS.filter((spot) => spot.pose === pose).length,
      ),
    ]),
  );
  const heads = instanced(headGeometry(), PEOPLE_SPOTS.length);
  const { lamp, glow, spot } = lampParts(context);
  const root = new Group();
  root.add(...bodies.values(), heads, lamp);
  const used = new Map<PersonPose, number>();
  const placed: Placed[] = PEOPLE_SPOTS.map((person, index) => {
    const slot = used.get(person.pose) ?? 0;
    used.set(person.pose, slot + 1);
    return {
      spot: person,
      base: standing(person),
      pose: bodies.get(person.pose) as InstancedMesh,
      slot,
      neck: new Vector3(...neckOf(POSES[person.pose])),
      seed: 13 * hash(index + 1),
      rim: person.frame === 'portal' && person.position[2] > LENGTH,
    };
  });
  const body = new Matrix4();
  const head = new Matrix4();
  const neck = new Matrix4();
  const hidden = new Matrix4().makeScale(0, 0, 0);
  const euler = new Euler();
  const turn = new Quaternion();
  const one = new Vector3(1, 1, 1);
  const at = new Vector3();
  let key = '';

  function shownNow(person: PersonSpot, base: Vector3, state: AssemblyState, portalShown: boolean) {
    const cut =
      state.cut !== 'none' &&
      person !== FACE_CHECK_SPOT &&
      base.x > CUT.x &&
      base.y > CUT.floorY + 0.01;
    const range = person.shown ?? [0, Infinity];
    return (
      (person.frame === 'machine' || portalShown) &&
      !cut &&
      state.phase >= range[0] &&
      state.phase <= range[1]
    );
  }

  return {
    root,
    update(state, portalShown, stretched) {
      const next = `${state.phase}:${state.run.distance}:${state.cut}:${portalShown}:${stretched}`;
      if (next === key) return;
      key = next;
      placed.forEach(({ spot: person, base, pose, slot, neck: offset, seed, rim }, index) => {
        const moved = rim && stretched;
        at.copy(moved ? RIM_SPOT : base);
        const shown = shownNow(person, base, state, portalShown);
        const t = state.phase + seed;
        if (person.frame === 'portal') at.z += state.run.distance;
        const sway = 0.025 * Math.sin(t * 0.9);
        const facing = (moved ? RIM_FACING_DEG : person.facingDeg) * RAD;
        body.compose(at, turn.setFromEuler(euler.set(sway * 0.5, facing, sway)), one);
        const angles = POSES[person.pose];
        euler.set(angles[0] * 0.6, 0.45 * Math.sin(t * 0.37) * Math.sin(t * 0.11 + 1), 0);
        head.multiplyMatrices(body, neck.compose(offset, turn.setFromEuler(euler), one));
        pose.setMatrixAt(slot, shown ? body : hidden);
        heads.setMatrixAt(index, shown ? head : hidden);
        if (person !== FACE_CHECK_SPOT) return;
        lamp.visible = shown;
        lamp.position.copy(LAMP_LOCAL).applyMatrix4(head);
        lamp.rotation.set(0, facing, 0);
      });
      [...bodies.values(), heads].forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
    },
    scaleGlow(cameraDistance) {
      const size = Math.min(GLOW_RANGE[1], Math.max(GLOW_RANGE[0], cameraDistance * 0.06));
      glow.scale.set(size, size, 1);
      spot.scale.set(size * 0.55, size * 0.55, 1);
    },
  };
}
