import { Vector3 } from 'three';
import type { Matrix4, Group } from 'three';
import { FULL_TURN, smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { Rig } from '../../../geometry/repair/rig';
import { ripple, sampleField } from '../../../geometry/repair/folds';
import { curvePath } from '../../../geometry/repair/path';
import { block } from '../../../geometry/repair/softBox';
import { drum, pipe, rod, spot, strap, turned } from '../../../geometry/repair/solids';
import type { Point3 } from '../../../geometry/repair/solids';
import { tubeGeometry } from '../../../geometry/repair/tube';
import { ARM_BOOM, BOOM_SPACING, WRIST_IN_HAND, BOOM_THICKNESS } from '../dimensions';
import { at, bolt, handrail } from '../hardware';
import { CRUMPLE_TILE, buildBatch, createBatch } from '../looks';
import type { Parts, RepairKit, Skin } from '../looks';
import { TONE, WARMTH } from '../tones';

export interface ArmJoints {
  readonly upper: Matrix4;
  readonly fore: Matrix4;
  readonly hand: Matrix4;
  readonly base: Matrix4;
}

export interface StationArm {
  readonly group: Group;
  setJoints(joints: ArmJoints): void;
}

const QUARTER = Math.PI / 2;
const RADIUS = BOOM_THICKNESS / 2;
const HAND = { x: 0, z: -0.31, top: -0.5, length: 0.7, radius: 0.205 } as const;
const BONE = { upper: 0, fore: 1, hand: 2, base: 3 } as const;
const ROW = 0.03;
const LONG = 1;
const PETALS = { count: 3, depth: 0.13, edge: 0.8 } as const;
const ELBOW: Point3 = WRIST_IN_HAND;
const STEM_BACK = -0.31;

interface Wrap {
  readonly length: number;
  readonly radius: number;
  readonly looseness: number;
  readonly seed: number;
  readonly square: number;
  readonly bands?: readonly number[];
}

const squareness = (angle: number, square: number): number =>
  (Math.abs(Math.cos(angle)) ** square + Math.abs(Math.sin(angle)) ** square) ** (-1 / square);

function clothWrap(kit: RepairKit, parts: Parts, place: Matrix4, form: Wrap, cut = 0): void {
  const { length, radius, looseness, seed, square, bands = [0.03, length - 0.03] } = form;
  const path = curvePath(
    [0, 0.33, 0.66, 1].map((share) => new Vector3(0, share * length, 0)),
    new Vector3(0, 0, 1),
  );
  const cols = Math.round((radius / 0.2) * 96 * kit.detail);
  const tie = (distance: number) =>
    distance < Math.min(...bands) || distance > Math.max(...bands)
      ? 0
      : Math.min(1, ...bands.map((band) => Math.abs(distance - band) / 0.05));
  const geometry = tubeGeometry({
    path,
    rows: Math.round((length / (length > LONG ? ROW : 0.012)) * kit.detail),
    cols,
    tile: CRUMPLE_TILE,
    radius: (_, angle) => radius * squareness(angle, square),
    height: (distance, angle) => {
      const around = angle / FULL_TURN;
      const free = smoothstep(tie(distance), 0, 1);
      const cloth = sampleField(kit.crumple, around * 2 + seed, distance * 1.1 + seed * 1.7);
      const pinch = 0.005 * Math.sin(angle * 9 + seed * 20) * (1 - free);
      return (
        looseness *
          free *
          (cloth * 3 +
            0.014 * ripple(Math.sin(angle) * 2, distance * 6, Math.cos(angle) * 2, seed * 11) +
            0.012) -
        pinch -
        (1 - free) * 0.004
      );
    },
  });
  if (cut) {
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      const angle = Math.atan2(position.getX(i), position.getZ(i));
      const slot = smoothstep(
        Math.abs(Math.sin((angle * PETALS.count) / 2)),
        PETALS.edge,
        PETALS.edge + 0.06,
      );
      const y = position.getY(i);
      const near = smoothstep(y, length - 0.16, length);
      position.setY(i, y - near * slot * cut);
    }
  }
  parts.add('cover', geometry, TONE.armCloth, place);
}

function patches(
  parts: Parts,
  place: Matrix4,
  radius: number,
  spots: readonly (readonly [number, number, number])[],
): void {
  spots.forEach(([angle, y, kind]) => {
    const surface = at(place, [Math.sin(angle) * radius, y, Math.cos(angle) * radius], 0, angle);
    if (kind === 0) {
      parts.add('metal', block(0.085, 0.06, 0.006, 0.002), TONE.aluminium, surface);
      parts.add('metal', block(0.072, 0.048, 0.008, 0.002), '#8e949c', surface);
    } else if (kind === 1)
      parts.add('rubber', block(0.035, 0.05, 0.007, 0.002), TONE.black, surface);
    else {
      parts.add('metal', block(0.05, 0.03, 0.028, 0.004), TONE.bronze, surface);
      bolt(parts, at(surface, [0, 0, 0.014], QUARTER), 0.007);
    }
  });
}

function ring(parts: Parts, place: Matrix4, radius: number): void {
  parts.add(
    'metal',
    turned(
      [
        [-0.035, radius * 0.9],
        [-0.02, radius * 0.93],
        [0.02, radius * 0.93],
        [0.035, radius * 0.9],
      ],
      48,
    ),
    TONE.dark,
    place,
  );
  for (let i = 0; i < 18; i += 1) {
    const angle = (i / 18) * FULL_TURN;
    parts.add(
      'metal',
      block(0.03, 0.034, 0.012, 0.002),
      i % 3 ? TONE.ring : TONE.electric,
      at(place, [Math.sin(angle) * radius * 0.94, 0, Math.cos(angle) * radius * 0.94], 0, angle),
    );
  }
}

function addHand(kit: RepairKit, parts: Parts): void {
  const base = spot([HAND.x, HAND.top - HAND.length, HAND.z]);
  clothWrap(
    kit,
    parts,
    base,
    {
      length: HAND.length,
      radius: HAND.radius,
      looseness: 1,
      seed: 0.22,
      square: 2.3,
      bands: [0.02, 0.3],
    },
    PETALS.depth,
  );
  const mouth = at(base, [0, HAND.length - 0.16, 0]);
  const r = HAND.radius;
  parts.add(
    'paint',
    turned(
      [
        [0.11, r * 0.93],
        [-0.02, r * 0.95],
        [-0.02, r * 0.7],
      ],
      48,
    ),
    TONE.lining,
    mouth,
  );
  parts.add(
    'paint',
    turned(
      [
        [0.02, r * 0.62],
        [0.02, r * 0.86],
        [0.05, r * 0.88],
        [0.05, r * 0.8],
        [0.02, r * 0.76],
        [0, r * 0.74],
        [0, r * 0.68],
        [-0.06, r * 0.66],
        [-0.06, r * 0.6],
        [-0.2, r * 0.56],
        [-0.2, 0],
      ],
      56,
    ),
    '#b5a83f',
    mouth,
  );
  parts.add(
    'metal',
    turned(
      [
        [0.035, r * 0.89],
        [0.062, r * 0.89],
        [0.062, r * 0.8],
      ],
      56,
    ),
    TONE.steel,
    mouth,
  );
  for (let i = 0; i < 44; i += 1) {
    const angle = (i / 44) * FULL_TURN;
    parts.add(
      'metal',
      block(0.008, 0.02, 0.012, 0.001),
      TONE.steel,
      at(mouth, [Math.sin(angle) * r * 0.885, 0.052, Math.cos(angle) * r * 0.885], 0, angle),
    );
  }
  for (let i = 0; i < 3; i += 1) {
    const angle = 0.5 + (i / 3) * FULL_TURN;
    parts.add(
      'metal',
      block(0.05, 0.09, 0.035, 0.005),
      TONE.dark,
      at(mouth, [Math.sin(angle) * r * 0.92, 0.02, Math.cos(angle) * r * 0.92], 0, angle),
    );
    parts.add(
      'metal',
      pipe(
        [
          [-0.1, 0, 0],
          [0, 0.004, 0.012],
          [0.1, 0, 0],
        ],
        0.0018,
        6,
      ),
      TONE.steel,
      at(mouth, [0, -0.03, 0], 0, angle),
    );
  }
  const camera = at(base, [0, 0.36, r + 0.045]);
  const seat = at(base, [0, 0.44, -r - 0.012]);
  parts.add('metal', block(0.2, 0.24, 0.05, 0.008), TONE.bronze, seat);
  parts.add('metal', drum(0.062, 0.05, 28), TONE.steel, at(seat, [0, 0, -0.02], -QUARTER));
  [-1, 1].forEach((side) =>
    parts.add('metal', block(0.03, 0.26, 0.09, 0.006), TONE.dark, at(seat, [side * 0.1, 0, 0.012])),
  );
  parts.add('metal', block(0.12, 0.2, 0.11, 0.01), TONE.electric, camera);
  parts.add('metal', drum(0.036, 0.05, 28), TONE.dark, at(camera, [0, 0.09, 0]));
  parts.add('metal', block(0.13, 0.06, 0.05, 0.006), TONE.bronze, at(camera, [0, -0.1, -0.03]));
  patches(parts, base, r + 0.028, [
    [1.7, 0.42, 0],
    [2.6, 0.5, 1],
    [-1.4, 0.36, 0],
    [-2.2, 0.52, 2],
    [2.3, 0.18, 2],
    [-0.8, 0.14, 1],
  ]);
  handrail(parts, at(base, [-r - 0.02, 0.24, 0.02], 0, 0, QUARTER), 0.22, TONE.bronze);
}

function addWrist(kit: RepairKit, parts: Parts): void {
  const top = HAND.top - HAND.length;
  const roll = spot([0, top - 0.33, HAND.z]);
  ring(parts, spot([0, top - 0.015, HAND.z]), RADIUS);
  clothWrap(kit, parts, roll, {
    length: 0.29,
    radius: RADIUS * 0.98,
    looseness: 0.6,
    seed: 0.61,
    square: 2.2,
  });
  const pitch = spot([-0.2, top - 0.53, HAND.z], 0, 0, -QUARTER);
  clothWrap(kit, parts, pitch, {
    length: 0.44,
    radius: RADIUS * 1.06,
    looseness: 1.1,
    seed: 0.87,
    square: 2.9,
  });
  parts.add(
    'cover',
    cap(kit, RADIUS * 1.06, 0.05, 0.3),
    TONE.armCloth,
    spot([-0.2, top - 0.53, HAND.z], 0, 0, QUARTER),
  );
  ring(parts, spot([0.255, top - 0.53, HAND.z], 0, 0, QUARTER), RADIUS * 1.02);
  const yaw = spot([ELBOW[0] + 0.12, ELBOW[1] + 0.03, HAND.z + 0.18], -QUARTER);
  clothWrap(kit, parts, yaw, {
    length: 0.5,
    radius: RADIUS * 1.03,
    looseness: 1.1,
    seed: 0.44,
    square: 2.8,
  });
  const yawEnd = (away: number, turn: number, seed: number) =>
    parts.add(
      'cover',
      cap(kit, RADIUS * 1.03, 0.05, seed),
      TONE.armCloth,
      spot([ELBOW[0] + 0.12, ELBOW[1] + 0.03, HAND.z + 0.18 - away], turn),
    );
  yawEnd(0, QUARTER, 0.7);
  yawEnd(0.5, -QUARTER, 0.2);
  patches(parts, roll, RADIUS + 0.018, [
    [0.4, 0.15, 0],
    [2, 0.12, 1],
    [-1.2, 0.16, 1],
  ]);
  patches(parts, pitch, RADIUS + 0.034, [
    [0.2, 0.2, 0],
    [1.5, 0.12, 1],
    [-1.3, 0.3, 0],
    [-2.4, 0.2, 2],
    [0.9, 0.36, 2],
  ]);
  patches(parts, yaw, RADIUS + 0.032, [
    [0.9, 0.18, 0],
    [2.2, 0.3, 0],
    [-0.4, 0.14, 1],
    [-1.6, 0.25, 2],
  ]);
  const hose: Point3[] = [
    [0.17, top + 0.12, HAND.z + 0.12],
    [0.3, top - 0.08, HAND.z + 0.2],
    [0.33, top - 0.3, HAND.z + 0.24],
    [0.2, top - 0.46, HAND.z + 0.21],
  ];
  parts.add('cloth', pipe(hose, 0.019, 14), TONE.hoseCloth);
}

const CAP_SQUARENESS = 2.8;

function cap(kit: RepairKit, radius: number, height: number, seed: number) {
  const path = curvePath(
    [0, 0.4, 0.7, 1].map((share) => new Vector3(0, share * height, 0)),
    new Vector3(0, 0, 1),
  );
  return tubeGeometry({
    path,
    rows: Math.round(22 * kit.detail),
    cols: Math.round(80 * kit.detail),
    tile: CRUMPLE_TILE,
    radius: (distance, angle) =>
      radius *
      squareness(angle, CAP_SQUARENESS) *
      Math.sqrt(Math.max(1 - (distance / height) ** 2.6, 1e-5)),
    height: (distance, angle) =>
      1.4 *
      sampleField(
        kit.crumple,
        Math.sin(angle) * (1 - distance / height) * 0.35 + seed,
        Math.cos(angle) * (1 - distance / height) * 0.35,
      ),
  });
}

const BOOM_START = 0.12;

function addBoom(kit: RepairKit, parts: Parts, seed: number): void {
  const place = spot([0, BOOM_START, 0]);
  const length = ARM_BOOM - 2 * BOOM_START;
  const bands = [0.02, 0.34, 0.9, 1.62, 2.4, 3.2, 4.1, 5.1, 5.9, 6.5, length - 0.02];
  clothWrap(kit, parts, place, {
    length,
    radius: RADIUS,
    looseness: 0.75,
    seed,
    square: 2.05,
    bands,
  });
  [BOOM_START - 0.04, ARM_BOOM - BOOM_START + 0.04].forEach((y) =>
    ring(parts, spot([0, y, 0]), RADIUS),
  );
  const spine = Array.from({ length: 18 }, (_, i): Point3 => [
    0.012 * Math.sin(i * 1.9 + seed * 9),
    0.3 + i * 0.38,
    RADIUS + 0.018 + 0.006 * Math.sin(i * 2.7),
  ]);
  parts.add('cloth', pipe(spine, 0.021, 14), TONE.hoseCloth);
  bands.slice(1, -1).forEach((y) => {
    const hoop = Array.from({ length: 25 }, (_, i): Point3 => {
      const angle = (i / 24) * FULL_TURN;
      return [Math.sin(angle) * (RADIUS + 0.003), y, Math.cos(angle) * (RADIUS + 0.003)];
    });
    parts.add('cloth', strap(hoop, 0.03, 0.004, [0, 0, 1]), TONE.ivoryShade, place);
    parts.add(
      'cloth',
      block(0.06, 0.05, 0.05, 0.012),
      TONE.ivory,
      at(place, [0, y, RADIUS + 0.02]),
    );
  });
  patches(parts, place, RADIUS + 0.014, [
    [2.4, 0.6, 0],
    [-1.8, 1.2, 1],
    [1.4, 2, 0],
    [-2.6, 2.8, 2],
    [2.1, 4.6, 0],
    [-1.5, 5.6, 1],
  ]);
}

const CAN = { over: 0.24, radius: 1.12 } as const;

function addJoint(kit: RepairKit, parts: Parts, y: number, to: number, seed: number): void {
  const from = -CAN.over;
  const length = to + CAN.over - from;
  const radius = RADIUS * CAN.radius;
  const place = spot([from, y, 0], 0, 0, -QUARTER);
  clothWrap(kit, parts, place, { length, radius, looseness: 1.1, seed, square: 2.8 });
  parts.add('cover', cap(kit, radius, 0.05, seed), TONE.armCloth, at(place, [0, length, 0]));
  parts.add(
    'cover',
    cap(kit, radius, 0.05, seed + 0.3),
    TONE.armCloth,
    at(place, [0, 0, 0], Math.PI),
  );
  patches(parts, place, radius + 0.03, [
    [0.6, length * 0.3, 0],
    [1.9, length * 0.7, 1],
    [-1.4, length * 0.5, 0],
    [-2.6, length * 0.25, 2],
  ]);
}

function addStem(parts: Parts): void {
  const mouth = HAND.top + 0.02;
  parts.add(
    'metal',
    rod([0, mouth - 0.06, STEM_BACK], [0, mouth + 0.12, STEM_BACK], 0.034, 18),
    TONE.bronze,
  );
}

const FOOT = { knee: 0.95, aside: 0.42, out: 1.1, up: 0.3, high: 0.668 } as const;

function addCarriageEnd(kit: RepairKit, parts: Parts): void {
  parts.within(spot([0, 0, 0], 0, 0, QUARTER).multiply(spot([0, -HAND.top, -HAND.z])));
  addHand(kit, parts);
  parts.within(undefined);
  const { knee, aside, out, up, high } = FOOT;
  const can = (place: Matrix4, length: number, seed: number) => {
    const radius = RADIUS * CAN.radius;
    clothWrap(kit, parts, place, { length, radius, looseness: 1, seed, square: 2.8 });
    parts.add('cover', cap(kit, radius, 0.05, seed), TONE.armCloth, at(place, [0, length, 0]));
    parts.add('cover', cap(kit, radius, 0.05, seed), TONE.armCloth, at(place, [0, 0, 0], Math.PI));
  };
  can(spot([HAND.length - 0.02, 0, 0], 0, 0, -QUARTER), 0.3, 0.13);
  can(spot([knee, -0.32, 0]), 0.6, 0.41);
  can(spot([knee, 0, 0.1], QUARTER), aside + 0.24, 0.77);
  can(spot([out - 0.36, up, high], 0, 0, -QUARTER), 0.66, 0.29);
  can(spot([out, up - 0.05, high]), 0.6, 0.93);
}

export function* createStationArm(kit: RepairKit, look: Omit<Skin, 'rig'>): Steps<StationArm> {
  const rig = new Rig({ bones: 4, limbs: 0, curves: 0 });
  const parts = createBatch(rig).warm(WARMTH.arm).on(BONE.upper);
  addBoom(kit, parts, 0.05);
  yield;
  addJoint(kit, parts, 0, 0.1, 0.71);
  addJoint(kit, parts, ARM_BOOM, BOOM_SPACING, 0.33);
  yield;
  addBoom(kit, parts.on(BONE.fore), 0.57);
  yield;
  addHand(kit, parts.on(BONE.hand));
  yield;
  addWrist(kit, parts);
  addStem(parts);
  yield;
  addCarriageEnd(kit, parts.on(BONE.base));
  yield;
  const group = buildBatch(kit, parts, 'station-arm', { ...look, rig });
  const setJoints = ({ upper, fore, hand, base }: ArmJoints) => {
    rig.setBone(BONE.upper, upper);
    rig.setBone(BONE.fore, fore);
    rig.setBone(BONE.hand, hand);
    rig.setBone(BONE.base, base);
  };
  return { group, setJoints };
}
