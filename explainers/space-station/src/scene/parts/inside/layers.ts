import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import type { Look } from '../../geometry/bin';
import type { CabinPen } from './cabinBin';
import type { Cabin } from './cabins';
import { LAYER } from './tones';

const ANGLE_STEP = 0.09;
const LENGTH_STEP = 1.2;
const CUT_SHINE = 0.3;

type Range = readonly [from: number, to: number];

const steps = ([from, to]: Range, step: number): number[] => {
  const count = Math.max(1, Math.ceil(Math.abs(to - from) / step));
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
};

const onHull = (along: number, angle: number, radius: number): [number, number, number] => [
  along,
  radius * Math.cos(angle),
  -radius * Math.sin(angle),
];

function ribbon(
  rows: readonly (readonly [number, number, number])[][],
  normalAt: (row: number, column: number) => readonly [number, number, number],
): BufferGeometry {
  const columns = rows[0].length;
  const corner = new Vector3(...rows[0][0]);
  const flip =
    new Vector3(...rows[1][0])
      .sub(corner)
      .cross(new Vector3(...rows[0][1]).sub(corner))
      .dot(new Vector3(...normalAt(0, 0))) < 0;
  const position = rows.flat(2);
  const normal = rows.flatMap((row, i) => row.flatMap((_, k) => [...normalAt(i, k)]));
  const uv = rows.flat().flatMap(([x, y, z]) => [x + z * WEAR_SHEAR, y + z]);
  const index: number[] = [];
  for (let i = 0; i < rows.length - 1; i += 1)
    for (let k = 0; k < columns - 1; k += 1) {
      const a = i * columns + k;
      const b = a + columns;
      index.push(...(flip ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, a + 1, b, b + 1]));
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

export function hullPatch(
  radius: number,
  along: Range,
  angles: Range,
  outward = true,
): BufferGeometry {
  const lengths = steps(along, LENGTH_STEP);
  const turns = steps(angles, ANGLE_STEP);
  const sense = outward ? 1 : -1;
  return ribbon(
    lengths.map((x) => turns.map((angle) => onHull(x, angle, radius))),
    (_, k) => [0, sense * Math.cos(turns[k]), -sense * Math.sin(turns[k])],
  );
}

function sideRim(radii: Range, along: Range, angle: number, sense: 1 | -1): BufferGeometry {
  const lengths = steps(along, LENGTH_STEP);
  return ribbon(
    lengths.map((x) => radii.map((radius) => onHull(x, angle, radius))),
    () => [0, -sense * Math.sin(angle), -sense * Math.cos(angle)],
  );
}

function endRim(radii: Range, along: number, angles: Range, sense: 1 | -1): BufferGeometry {
  const turns = steps(angles, ANGLE_STEP);
  return ribbon(
    turns.map((angle) => radii.map((radius) => onHull(along, angle, radius))),
    () => [sense, 0, 0],
  );
}

export interface Door {
  readonly half: number;
  readonly corner: number;
  readonly deep: number;
}

function doorEdge({ half, corner }: Door, angle: number): [y: number, z: number] {
  const [y, z] = [Math.cos(angle), Math.sin(angle)];
  const flat = half - corner;
  const straight = half / Math.max(Math.abs(y), Math.abs(z));
  if (Math.min(Math.abs(y), Math.abs(z)) * straight < flat) return [y * straight, z * straight];
  const dot = (Math.abs(y) + Math.abs(z)) * flat;
  const reach = dot + Math.sqrt(dot * dot - 2 * flat * flat + corner * corner);
  return [y * reach, z * reach];
}

const DOOR_STEPS = 64;

export function wallWithDoor(
  along: number,
  sense: 1 | -1,
  radius: number,
  door: Door,
): BufferGeometry[] {
  const turns = Array.from({ length: DOOR_STEPS + 1 }, (_, i) => (i / DOOR_STEPS) * Math.PI * 2);
  const edge = turns.map((angle) => doorEdge(door, angle));
  const wall = ribbon(
    turns.map((angle, i) => [
      [along, Math.cos(angle) * radius, Math.sin(angle) * radius],
      [along, ...edge[i]],
    ]),
    () => [-sense, 0, 0],
  );
  const tunnel = ribbon(
    edge.map(([y, z]) => [
      [along, y, z],
      [along + sense * door.deep, y, z],
    ]),
    (i) => [0, -Math.cos(turns[i]), -Math.sin(turns[i])],
  );
  return [wall, tunnel];
}

interface Layer {
  readonly depth: number;
  readonly thick: number;
  readonly inset: number;
  readonly face: Look;
  readonly edge: Look;
}

const LAYERS: readonly Layer[] = [
  { depth: 0.004, thick: 0.018, inset: 0, face: LAYER.shield, edge: LAYER.shieldCut },
  { depth: 0.062, thick: 0.045, inset: 0.1, face: LAYER.blanket, edge: LAYER.blanketCut },
  { depth: 0.112, thick: 0.022, inset: 0.2, face: LAYER.fabric, edge: LAYER.fabricCut },
  { depth: 0.165, thick: 0.034, inset: 0.31, face: LAYER.hull, edge: LAYER.hullCut },
];

const TUCK = 0.05;
const WEAR_SHEAR = 0.37;
const OVERLAP = 0.12;
const RIB = { step: 0.155, lift: 0.014, wide: 0.012 } as const;

export function hullOpening({ cut, from, to, nearStep }: Cabin): { along: Range; angles: Range } {
  const { inset } = LAYERS[LAYERS.length - 1];
  const turn = inset / cut.radius;
  return {
    along: [from + inset * nearStep, to - inset],
    angles: [cut.middle - cut.half + turn, cut.middle + cut.half - turn],
  };
}

export function buildLayers(pen: CabinPen, cabin: Cabin): void {
  const { cut, from, to, nearStep } = cabin;
  const low = cut.middle - cut.half;
  const high = cut.middle + cut.half;
  LAYERS.forEach(({ depth, thick, inset, face, edge }, i) => {
    const radius = cut.radius - depth;
    const tucked = Math.max(0, (LAYERS[i - 1]?.inset ?? 0) - TUCK);
    const turn = (metres: number): number => metres / cut.radius;
    const hole: Range = [from + inset * nearStep, to - inset];
    const gap: Range = [low + turn(inset), high - turn(inset)];
    const outerHole: Range = [from + tucked * nearStep, to - tucked];
    const outerGap: Range = [low + turn(tucked), high - turn(tucked)];
    const add = (geometry: BufferGeometry, look: Look, shine = 0): void => {
      pen.lit(shine).add(geometry, look);
      geometry.dispose();
    };
    if (i > 0) {
      add(hullPatch(radius, outerHole, [outerGap[0], gap[0]]), face);
      add(hullPatch(radius, outerHole, [gap[1], outerGap[1]]), face);
      add(hullPatch(radius, [outerHole[0], hole[0]], gap), face);
      add(hullPatch(radius, [hole[1], outerHole[1]], gap), face);
    }
    const radii: Range = [radius - thick, radius];
    add(sideRim(radii, hole, gap[0], 1), edge, CUT_SHINE);
    add(sideRim(radii, hole, gap[1], -1), edge, CUT_SHINE);
    add(endRim(radii, hole[0], gap, 1), edge, CUT_SHINE);
    add(endRim(radii, hole[1], gap, -1), edge, CUT_SHINE);
  });
  ribs(pen, cabin);
}

function ribs(pen: CabinPen, { cut, from, to, nearStep }: Cabin): void {
  const last = LAYERS[LAYERS.length - 1];
  const before = LAYERS[LAYERS.length - 2];
  const radius = cut.radius - last.depth + RIB.lift / 2;
  const turn = (metres: number): number => metres / cut.radius;
  const bin = pen.lit();
  const bar = (at: number, angle: number, size: readonly [number, number, number]): void => {
    bin.box(LAYER.hullRib, onHull(at, angle, radius), size, { turn: [-angle, 0, 0] });
  };
  const band = last.inset - before.inset;
  const low = cut.middle - cut.half + turn(before.inset);
  const high = cut.middle + cut.half - turn(before.inset);
  for (let x = from + before.inset * nearStep; x < to - before.inset; x += RIB.step)
    for (const angle of [low + turn(band / 2), high - turn(band / 2)])
      bar(x, angle, [RIB.wide, RIB.lift, band]);
  for (let angle = low; angle < high; angle += turn(RIB.step))
    for (const [x, reach] of [
      [from + (before.inset + band / 2) * nearStep, band * nearStep],
      [to - before.inset - band / 2, band],
    ])
      bar(x, angle, [reach, RIB.lift, RIB.wide]);
}

export function buildLining(pen: CabinPen, cabin: Cabin): void {
  const { depth, thick } = LAYERS[LAYERS.length - 1];
  const { angles } = hullOpening(cabin);
  const geometry = hullPatch(
    cabin.cut.radius - depth - thick,
    [cabin.from - OVERLAP, cabin.to + OVERLAP],
    [angles[1] - TUCK, angles[0] + Math.PI * 2 + TUCK],
    false,
  );
  pen.lit().add(geometry, LAYER.lining);
  geometry.dispose();
}
