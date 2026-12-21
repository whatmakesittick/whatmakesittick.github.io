import type { BufferGeometry } from 'three';
import type { Point, SegmentId, Side } from '../../../ids';
import { SIDE_IDS } from '../../../ids';
import { clearHoles, clearSpans, notched, webPieces } from './access';
import { HIP_HALF_SPAN, HIP_YAW_Y } from './drums';
import type { Axis } from './shapes';
import { SHADE } from './shapes';
import { block, bolt, boltRing, circle, inset, merged, plate, rod } from './shapes';

type Outline = readonly (readonly [number, number])[];
type Holes = readonly (readonly [number, number, number])[];

interface Cast {
  readonly web: number;
  readonly depth: number;
  readonly lip: number;
  readonly ribs: readonly Outline[];
}

const THIGH_X = 0.043;
const THIGH_BOLT_X = 0.0465;
const THIGH_BOLTS = [
  [-0.06, -0.065],
  [-0.332, -0.034],
  [-0.1, 0.02],
  [-0.3, 0.02],
] as const;
const BAY_SIDE: Side = 'right';
const BOTH_SIDES = [-1, 1] as const;
const OUTER_SIDE = [-1] as const;
const INNER_SIDE = [1] as const;
const RIB_HALF = 0.003;
const RIB_SPANS = [
  [-0.105, -0.03, 0.068],
  [-0.2, -0.03, 0.066],
  [-0.29, -0.03, 0.054],
] as const;
const THIGH_LIP = 0.006;
const THIGH_WEB = {
  width: 0.07,
  top: -0.045,
  bottom: -0.335,
  z: -0.012,
  thickness: 0.008,
} as const;

function ribs(spans: typeof RIB_SPANS | ReturnType<typeof clearSpans>): Outline[] {
  return spans.map(([y, back, front]) => [
    [back, y - RIB_HALF],
    [front, y - RIB_HALF],
    [front, y + RIB_HALF],
    [back, y + RIB_HALF],
  ]);
}

const THIGH_CAST: Cast = { web: 0.004, depth: 0.0075, lip: THIGH_LIP, ribs: ribs(RIB_SPANS) };
const SHIN_CAST: Cast = { web: 0.004, depth: 0.006, lip: 0.005, ribs: [] };

export const PINS = {
  hipPelvis: [0.09, 0.035, 0.045],
  hipThigh: [0, -0.265, 0.045],
  elbowUpper: [0, -0.125, -0.004],
  elbowForearm: [0, -0.02, -0.03],
  ankleShin: [0.024, -0.1, -0.075],
  ankleFoot: [0.026, -0.005, -0.045],
  rocker: [0, -0.332, -0.034],
  shinLug: [0, -0.0805, -0.022],
} as const satisfies Record<string, Point>;

const THIGH_CHEEK: Outline = [
  [0.07, -0.035],
  [0.075, -0.17],
  [0.062, -0.27],
  [0.048, -0.34],
  [0.035, -0.415],
  [0, -0.432],
  [-0.025, -0.425],
  [-0.04, -0.385],
  [-0.046, -0.33],
  [-0.056, -0.26],
  [-0.064, -0.17],
  [-0.074, -0.075],
  [-0.07, -0.035],
];
const THIGH_HOLES: Holes = [
  [0, -0.407, 0.011],
  [-0.034, -0.332, 0.004],
  [-0.065, -0.06, 0.004],
  [0.008, -0.15, 0.022],
  [0.004, -0.245, 0.017],
];
const SHIN_CHEEK: Outline = [
  [0.026, 0.02],
  [0.042, -0.06],
  [0.044, -0.2],
  [0.03, -0.33],
  [0.016, -0.392],
  [-0.012, -0.395],
  [-0.02, -0.33],
  [-0.03, -0.15],
  [-0.042, -0.07],
  [-0.026, 0.016],
];
const SHIN_HOLES: Holes = [
  [0, 0, 0.007],
  [0.006, -0.13, 0.013],
  [0.006, -0.24, 0.011],
  [0, -0.382, 0.007],
];
const ARM_CHEEK: Outline = [
  [0.028, -0.105],
  [0.03, -0.25],
  [0.022, -0.29],
  [0, -0.303],
  [-0.022, -0.29],
  [-0.03, -0.25],
  [-0.028, -0.105],
];
const ARM_HOLES: Holes = [
  [0, -0.275, 0.008],
  [0.016, -0.2, 0.007],
];
const CHEST_RAIL: Outline = [
  [-0.088, 0.09],
  [0.06, 0.095],
  [0.085, 0.13],
  [0.085, 0.355],
  [0.06, 0.385],
  [-0.088, 0.4],
];
const CHEST_RAIL_HOLES: Holes = [
  [0, 0.17, 0.026],
  [0, 0.28, 0.026],
];
const BACK_PLATE: Outline = [
  [-0.07, 0.088],
  [0.07, 0.088],
  [0.09, 0.105],
  [0.09, 0.41],
  [0.07, 0.43],
  [-0.07, 0.43],
  [-0.09, 0.41],
  [-0.09, 0.105],
];
const COLLAR_HALF: Outline = [
  [0.1, -0.052],
  [0.13, -0.04],
  [0.144, -0.012],
  [0.144, 0.012],
  [0.13, 0.04],
  [0.108, 0.052],
  [0.104, 0.062],
  [0.076, 0.062],
  [0.072, 0.05],
  [0.04, 0.044],
];
const COLLAR: Outline = [
  ...COLLAR_HALF,
  ...COLLAR_HALF.map(([x, z]): [number, number] => [-x, z]).reverse(),
];
const COLLAR_HOLE = 0.0405;
const COLLAR_THICKNESS = 0.01;
const COLLAR_BOLT_RADIUS = 0.048;
const COLLAR_BOLTS = 6;
const KEEL = { size: [0.076, 0.124, 0.084], centre: [0, 0.042, -0.008] } as const;
const KEEL_FACE: Outline = [
  [-0.03, -0.012],
  [0.03, -0.012],
  [0.03, 0.06],
  [-0.03, 0.06],
];
const WAIST_FLANGE = { y: 0.11, z: -0.01, radius: 0.042, thickness: 0.012, adapter: 0.03 };
const WAIST_BOLTS = 8;

function sign(side: Side): number {
  return side === 'right' ? -1 : 1;
}

function mirror([x, y, z]: Point, s: number): Point {
  return [x * s, y, z];
}

function cheeks(outline: Outline, holes: Holes, x: number, thickness: number) {
  return [-x, x].map((offset) => plate({ outline, holes, thickness, offset }));
}

function castCheeks(
  outline: Outline,
  holes: Holes,
  x: number,
  cast: Cast,
  sides: readonly number[] = BOTH_SIDES,
) {
  const cutout = inset(outline, cast.lip);
  const lipX = x - cast.web / 2 - cast.depth / 2;
  return sides.flatMap((s) => [
    plate({ outline, holes, thickness: cast.web, offset: s * x }),
    plate({
      outline,
      cutout,
      thickness: cast.depth,
      offset: s * lipX,
      bevel: 0.0012,
      shade: SHADE.pocket,
    }),
    ...cast.ribs.map((rib) =>
      plate({ outline: rib, thickness: cast.depth * 0.8, offset: s * lipX, bevel: 0.001 }),
    ),
  ]);
}

function ears(pin: Point, gap: number, size: Point): BufferGeometry[] {
  return [-1, 1].map((s) => block(size, [pin[0] + s * gap, pin[1], pin[2]], 0.002));
}

function bolts(points: readonly Point[], axis: Axis): BufferGeometry[] {
  return points.map((point) => bolt(point, axis));
}

function keel(): BufferGeometry[] {
  const [w, h, d] = KEEL.size;
  const [x, y, z] = KEEL.centre;
  const cutout = inset(KEEL_FACE, 0.007);
  const faces = [-1, 1].map((s) =>
    plate({
      outline: KEEL_FACE,
      cutout,
      thickness: 0.005,
      normal: 'z',
      offset: z + s * (d / 2 + 0.0015),
      bevel: 0.001,
      shade: SHADE.pocket,
    }),
  );
  const sideBolts = [-1, 1].flatMap((s): Point[] => [
    [s * (w / 2 + 0.0012), 0, z - 0.022],
    [s * (w / 2 + 0.0012), 0, z + 0.022],
    [s * (w / 2 + 0.0012), 0.088, z],
  ]);
  return [block([w, h, d], [x, y, z], 0.008), ...faces, ...bolts(sideBolts, 'x')];
}

function waistFlange(): BufferGeometry[] {
  const { y, z, radius, thickness, adapter } = WAIST_FLANGE;
  const top = y + thickness / 2;
  const adapterLength = 0.009;
  return [
    plate({
      outline: circle(radius, 32).map(([a, b]): [number, number] => [a, b + z]),
      thickness,
      normal: 'y',
      offset: y,
      bevel: 0.002,
    }),
    rod(adapter, adapterLength, [0, top + adapterLength / 2, z], 'y', 24),
    ...boltRing(WAIST_BOLTS, radius - 0.0065, [0, top, z], 'y'),
  ];
}

function hipMount(side: Side): BufferGeometry[] {
  const s = sign(side);
  const pin = mirror(PINS.hipPelvis, s);
  const top = HIP_YAW_Y + COLLAR_THICKNESS / 2;
  return [
    block([0.026, 0.032, 0.012], [pin[0], 0.058, pin[2] + 0.008], 0.003),
    ...ears(pin, 0.0105, [0.005, 0.026, 0.026]),
    rod(0.004, 0.03, pin, 'x'),
    block([0.03, 0.006, 0.022], [s * HIP_HALF_SPAN, 0.0425, -0.024], 0.002),
    ...boltRing(COLLAR_BOLTS, COLLAR_BOLT_RADIUS, [s * HIP_HALF_SPAN, top, 0], 'y'),
  ];
}

function pelvis(): BufferGeometry {
  return merged([
    plate({
      outline: COLLAR,
      holes: [-1, 1].map((s) => [s * HIP_HALF_SPAN, 0, COLLAR_HOLE] as const),
      thickness: COLLAR_THICKNESS,
      normal: 'y',
      offset: HIP_YAW_Y,
      bevel: 0.002,
    }),
    ...keel(),
    ...waistFlange(),
    ...SIDE_IDS.flatMap(hipMount),
  ]);
}

function chest(): BufferGeometry {
  return merged([
    plate({
      outline: BACK_PLATE,
      holes: [[0, 0.3, 0.028]],
      thickness: 0.01,
      normal: 'z',
      offset: -0.095,
    }),
    ...cheeks(CHEST_RAIL, CHEST_RAIL_HOLES, 0.112, 0.008),
    plate({
      outline: [
        [-0.12, -0.045],
        [0.12, -0.045],
        [0.12, 0.1],
        [-0.12, 0.1],
      ],
      thickness: 0.008,
      normal: 'y',
      offset: 0.092,
    }),
    block([0.27, 0.04, 0.085], [0, 0.418, -0.02], 0.008),
    block([0.07, 0.03, 0.06], [0, 0.452, -0.02], 0.008),
    ...bolts(
      [-0.1, -0.05, 0, 0.05, 0.1].map((x): Point => [x, 0.418, 0.0235]),
      'z',
    ),
    ...bolts(
      [-0.117, 0.117].flatMap((x): Point[] => [
        [x, 0.13, -0.06],
        [x, 0.36, -0.06],
        [x, 0.37, 0.05],
      ]),
      'x',
    ),
  ]);
}

function upperArm(side: Side): BufferGeometry {
  const pin = PINS.elbowUpper;
  const x = sign(side) * 0.0295;
  return merged([
    ...cheeks(ARM_CHEEK, ARM_HOLES, 0.026, 0.005),
    ...ears(pin, 0.0095, [0.005, 0.02, 0.02]),
    block([0.042, 0.012, 0.018], [0, pin[1] + 0.014, pin[2]], 0.003),
    rod(0.0035, 0.052, pin, 'x'),
    rod(0.0085, 0.056, [0, -0.275, 0], 'x'),
    ...bolts(
      [
        [x, -0.16, 0.018],
        [x, -0.24, 0.018],
      ],
      'x',
    ),
  ]);
}

function thighWeb(from: number, to: number): BufferGeometry {
  const { width, z, thickness } = THIGH_WEB;
  return block([width, from - to, thickness], [0, (from + to) / 2, z], 0.003);
}

function openCheeks(sides: readonly number[]): BufferGeometry[] {
  const cast = { ...THIGH_CAST, ribs: ribs(clearSpans(RIB_SPANS, THIGH_LIP)) };
  return castCheeks(notched(THIGH_CHEEK), clearHoles(THIGH_HOLES), THIGH_X, cast, sides);
}

function thighCheeks(open: boolean): BufferGeometry[] {
  const { top, bottom } = THIGH_WEB;
  if (!open)
    return [...castCheeks(THIGH_CHEEK, THIGH_HOLES, THIGH_X, THIGH_CAST), thighWeb(top, bottom)];
  return [
    ...openCheeks(INNER_SIDE),
    ...webPieces(top, bottom).map(([from, to]) => thighWeb(from, to)),
  ];
}

function cheekBolts(side: Side): BufferGeometry[] {
  return bolts(
    THIGH_BOLTS.map(([y, z]): Point => [sign(side) * THIGH_BOLT_X, y, z]),
    'x',
  );
}

function thigh(side: Side, open = false): BufferGeometry {
  const pin = PINS.hipThigh;
  return merged([
    ...thighCheeks(open),
    block([0.08, 0.016, 0.04], [0, -0.062, -0.025], 0.005),
    block([0.03, 0.012, 0.03], [0, pin[1] - 0.015, pin[2] - 0.018], 0.003),
    ...ears(pin, 0.0095, [0.005, 0.024, 0.024]),
    rod(0.004, 0.03, pin, 'x'),
    rod(0.005, 0.092, [0, -0.06, -0.065], 'x'),
    rod(0.004, 0.092, PINS.rocker, 'x'),
    rod(0.007, 0.092, [0, -0.407, 0], 'x'),
    ...(open ? [] : cheekBolts(side)),
  ]);
}

function shin(): BufferGeometry {
  return merged([
    rod(0.02, 0.07, [0, 0, 0], 'x', 24),
    ...castCheeks(SHIN_CHEEK, SHIN_HOLES, 0.026, SHIN_CAST),
    block([0.042, 0.25, 0.008], [0, -0.2, 0.03], 0.003),
    block([0.024, 0.02, 0.02], [0, PINS.shinLug[1], -0.03], 0.004),
    rod(0.003, 0.04, PINS.shinLug, 'x'),
    block([0.074, 0.016, 0.03], [0, PINS.ankleShin[1], -0.05], 0.004),
    ...[-1, 1].flatMap((s) => {
      const pin: Point = [s * PINS.ankleShin[0], PINS.ankleShin[1], PINS.ankleShin[2]];
      return [...ears(pin, 0.0085, [0.004, 0.02, 0.022]), rod(0.003, 0.022, pin, 'x')];
    }),
    rod(0.0075, 0.072, [0, -0.382, 0], 'x'),
  ]);
}

export function footLugGeometry(): BufferGeometry {
  return merged([
    block([0.07, 0.012, 0.03], [0, -0.03, -0.045], 0.004),
    ...[-1, 1].flatMap((s) => {
      const pin: Point = [s * PINS.ankleFoot[0], PINS.ankleFoot[1], PINS.ankleFoot[2]];
      return [...ears(pin, 0.0085, [0.004, 0.03, 0.02]), rod(0.003, 0.022, pin, 'x')];
    }),
  ]);
}

export function bayThighGeometry(): BufferGeometry {
  return thigh(BAY_SIDE, true);
}

export function bayCheekGeometry(): BufferGeometry {
  return merged([...openCheeks(OUTER_SIDE), ...cheekBolts(BAY_SIDE)]);
}

export function* frameGeometries(): Generator<void, Map<SegmentId, BufferGeometry>, void> {
  const frames = new Map<SegmentId, BufferGeometry>([
    ['pelvis', pelvis()],
    ['chest', chest()],
  ]);
  yield;
  for (const side of SIDE_IDS) {
    frames.set(`${side}UpperArm`, upperArm(side));
    frames.set(`${side}Thigh`, thigh(side));
    frames.set(`${side}Shin`, shin());
    yield;
  }
  return frames;
}
