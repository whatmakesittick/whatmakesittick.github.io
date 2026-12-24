import { Vector3 } from 'three';
import type { Matrix4 } from 'three';
import type { Group } from 'three';
import { smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { ripple, sampleField } from '../../../geometry/repair/folds';
import type { HeightField } from '../../../geometry/repair/folds';
import { block, softBox } from '../../../geometry/repair/softBox';
import type { SkinPoint } from '../../../geometry/repair/softBox';
import { pipe, spot, strap } from '../../../geometry/repair/solids';
import type { Point2, Point3 } from '../../../geometry/repair/solids';
import { INBOARD_RAIL, GRIP_RAIL, PUMP } from '../dimensions';
import { at, handrail, nameplate } from '../hardware';
import { CRUMPLE_TILE, buildBatch, createBatch } from '../looks';
import type { Parts, RepairKit, Skin } from '../looks';
import type { LabelText } from '../labels';
import { TONE, WARMTH } from '../tones';

const SIZE = [PUMP.coverEnd - PUMP.coverStart, PUMP.height - PUMP.base, PUMP.coverWidth] as const;
const CENTER: Point3 = [(PUMP.coverEnd + PUMP.coverStart) / 2, PUMP.base + SIZE[1] / 2, 0];
const ROUND = 0.038;
const FOLD = {
  lift: 4.2,
  stretch: 2.3,
  seam: 0.09,
  pillow: 0.022,
  sag: 0.009,
  pitch: 2.2,
  seed: 2,
} as const;
const BOTTOM = 3;
const TABS = {
  count: 14,
  width: 0.017,
  length: 0.075,
  inset: 0.13,
  lift: 0.006,
  row: 0.085,
} as const;
type Triple = [number, number, number];
const SLOTS = { rows: [0.17, -0.17], columns: [-0.52, 0, 0.52], length: 0.17 } as const;
const HEM = { radius: 0.0048, lift: 0.004, steps: 14 } as const;
const [LONG, TALL, WIDE] = SIZE;
const QUARTER = Math.PI / 2;

function sag(x: number, y: number, z: number): number {
  const { pitch } = FOLD;
  return FOLD.sag * ripple(x * pitch, y * pitch, z * pitch, FOLD.seed);
}

function coverHeight(field: HeightField, point: SkinPoint): number {
  const { stretch, seam, lift, pillow } = FOLD;
  const u = point.a / (CRUMPLE_TILE * stretch) + point.face * 0.31;
  const v = point.b / (CRUMPLE_TILE * stretch) + point.face * 0.17;
  const free = smoothstep(point.edge, 0, seam);
  return (
    free * lift * sampleField(field, u, v) +
    pillow * Math.sqrt(point.pillow) * free +
    sag(point.position.x, point.position.y, point.position.z)
  );
}

function hemLine(from: Point3, to: Point3): Point3[] {
  return Array.from({ length: HEM.steps + 1 }, (_, i) => {
    const point = from.map((value, axis) => value + ((to[axis] - value) * i) / HEM.steps);
    const lift = HEM.lift + sag(point[0], point[1], point[2]);
    const inward = ROUND * (1 - Math.SQRT1_2);
    return point.map((value, axis) => {
      const half = SIZE[axis] / 2;
      if (Math.abs(value) < half - 1e-6) return value;
      const shared = point.filter((v, i) => Math.abs(v) >= SIZE[i] / 2 - 1e-6).length;
      return Math.sign(value) * (half - (shared > 1 ? inward : 0) + lift * Math.SQRT1_2);
    }) as [number, number, number];
  });
}

export function* createCover(kit: RepairKit, skin: Skin): Steps<Group> {
  const parts = createBatch().warm(WARMTH.cover);
  const middle = spot(CENTER);
  const cell = 0.018 / kit.detail;
  parts.add(
    'cover',
    softBox({
      size: SIZE,
      openFace: BOTTOM,
      round: ROUND,
      cell,
      tile: CRUMPLE_TILE,
      height: (point) => coverHeight(kit.crumple, point),
      shade: (point) => {
        const grime = 0.93 + 0.07 * smoothstep(point.edge, 0, 0.05);
        return [grime, grime * 0.995, grime * 0.975];
      },
    }),
    TONE.ivory,
    middle,
  );
  yield;
  const [x, y, z] = [LONG / 2, TALL / 2, WIDE / 2];
  const edges: readonly (readonly [Point3, Point3])[] = [
    [
      [-x, y, z],
      [x, y, z],
    ],
    [
      [-x, y, -z],
      [x, y, -z],
    ],
    [
      [-x, y, -z],
      [-x, y, z],
    ],
    [
      [x, y, -z],
      [x, y, z],
    ],
    [
      [-x, -y, z],
      [-x, y, z],
    ],
    [
      [x, -y, z],
      [x, y, z],
    ],
    [
      [-x, -y, -z],
      [-x, y, -z],
    ],
    [
      [x, -y, -z],
      [x, y, -z],
    ],
  ];
  edges.forEach(([from, to]) =>
    parts.add('cover', pipe(hemLine(from, to), HEM.radius, 6), TONE.ivoryShade, middle),
  );
  yield;
  addTabs(kit, parts, middle);
  addSlots(kit, parts, middle);
  yield;
  addPatches(kit, parts, middle);
  addRails(parts);
  yield;
  return buildBatch(kit, parts, 'pump-cover', skin);
}

type FaceName = 'top' | 'front' | 'back' | 'end';

const WALLS: Readonly<
  Record<FaceName, { face: number; swap: boolean; half: Point2; out: number }>
> = {
  top: { face: 2, swap: true, half: [LONG / 2, WIDE / 2], out: TALL / 2 },
  front: { face: 4, swap: false, half: [LONG / 2, TALL / 2], out: WIDE / 2 },
  back: { face: 5, swap: true, half: [LONG / 2, TALL / 2], out: WIDE / 2 },
  end: { face: 1, swap: false, half: [WIDE / 2, TALL / 2], out: LONG / 2 },
};

function wallPoint(name: FaceName, x: number, y: number, out: number): Point3 {
  if (name === 'top') return [x, out, y];
  if (name === 'front') return [x, y, out];
  return name === 'back' ? [x, y, -out] : [-out, y, x];
}

function onCloth(kit: RepairKit, middle: Matrix4, name: FaceName, x: number, y: number): Matrix4 {
  const { face, swap, half, out } = WALLS[name];
  const flat = new Vector3(...wallPoint(name, x, y, out));
  const lift = coverHeight(kit.crumple, {
    position: flat,
    face,
    a: swap ? y : x,
    b: swap ? x : y,
    edge: Math.min(half[0] - Math.abs(x), half[1] - Math.abs(y)),
    pillow: (1 - (x / half[0]) ** 2) * (1 - (y / half[1]) ** 2),
  });
  const turn: Point3 = {
    top: [-QUARTER, 0, 0] as const,
    front: [0, 0, 0] as const,
    back: [0, Math.PI, 0] as const,
    end: [0, -QUARTER, 0] as const,
  }[name];
  return at(middle, wallPoint(name, x, y, out + lift), ...turn);
}

function addTabs(kit: RepairKit, parts: Parts, middle: Matrix4): void {
  const span = LONG - 2 * TABS.inset;
  const line = TABS.row - WIDE / 2;
  const along = (share: number) => -span / 2 + span * share;
  for (let i = 0; i < TABS.count; i += 1) {
    const x = along(i / (TABS.count - 1));
    const tab = Array.from({ length: 5 }, (_, step): Point3 => {
      const reach = (step / 4 - 0.5) * TABS.length;
      const place = onCloth(kit, middle, 'top', x + 0.004 * Math.sin(i * 2.3) * step, line + reach);
      const rise = TABS.lift * (step % 4 === 0 ? 0 : 1);
      return new Vector3(0, 0, rise).applyMatrix4(place).toArray() as Triple;
    });
    parts.add('rubber', strap(tab, TABS.width, 0.004), TONE.black);
  }
}

function addSlots(kit: RepairKit, parts: Parts, middle: Matrix4): void {
  const slot = (name: FaceName, x: number, y: number) => {
    const place = onCloth(kit, middle, name, x, y);
    const length = SLOTS.length;
    const gap = block(length * 0.92, 0.008, 0.008, 0.002);
    parts.add('rubber', gap, TONE.black, at(place, [0, -0.014, 0]));
    const loop = strap(
      [
        [-length / 2, 0, -0.002],
        [-length / 4, 0.001, 0.008],
        [length / 4, -0.002, 0.01],
        [length / 2, 0, -0.002],
      ],
      0.024,
      0.004,
      [0, 0, 1],
    );
    parts.add('cover', loop, TONE.ivory, place);
  };
  SLOTS.rows.forEach((row) => {
    SLOTS.columns.forEach((column) => {
      if (row < 0) slot('back', column, row - 0.08);
      slot('front', column, row - 0.1);
    });
    [-0.32, 0.32].forEach((side) => slot('end', side, row));
  });
}

function addPatches(kit: RepairKit, parts: Parts, middle: Matrix4): void {
  const flap = softBox({
    size: [0.46, 0.34, 0.012],
    round: 0.005,
    cell: 0.03,
    tile: CRUMPLE_TILE,
    height: ({ position }) => 0.005 * ripple(position.x * 9, position.y * 9, 0, 4),
  });
  parts.add('cover', flap, TONE.ivory, at(onCloth(kit, middle, 'top', 0.42, 0.28), [0, 0, 0.004]));
  const tag = (name: FaceName, x: number, y: number, text: LabelText, width: number) =>
    nameplate(parts, at(onCloth(kit, middle, name, x, y), [0, 0, 0.003]), text, width);
  tag('top', -0.38, 0.2, 'PUMP MODULE', 0.2);
  tag('back', 0, 0.3, 'P1-0427', 0.13);
  tag('front', 0.1, 0.24, 'P1-0427', 0.13);
  tag('end', 0, 0.28, 'CAUTION', 0.1);
}

function addRails(parts: Parts): void {
  const { x, z, from, to, lift } = INBOARD_RAIL;
  const place = spot([x + lift, (from + to) / 2, z], 0, 0, QUARTER);
  handrail(parts, place, to - from);
  [-1, 1].forEach((wall) =>
    [-1, 1].forEach((side) => {
      const out = wall * (GRIP_RAIL.z - GRIP_RAIL.lift);
      const seat = spot([side * GRIP_RAIL.x, GRIP_RAIL.y, out], wall * QUARTER);
      handrail(parts, seat, GRIP_RAIL.length);
    }),
  );
}
