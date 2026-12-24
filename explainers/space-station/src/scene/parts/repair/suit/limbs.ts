import { Matrix4 } from 'three';
import type { BufferGeometry, Vector3 } from 'three';
import { clampedCurve } from '@core/rig/curve';
import type { Key } from '@core/rig/curve';
import { FULL_TURN, lerp, smoothstep } from '@core/math';
import { ripple, sampleField } from '../../../geometry/repair/folds';
import { straightPath } from '../../../geometry/repair/path';
import { pipe } from '../../../geometry/repair/solids';
import { surfaceGeometry } from '../../../geometry/repair/surface';
import { tubeGeometry } from '../../../geometry/repair/tube';
import { CRUMPLE_TILE, GATHER_TILE } from '../looks';
import type { Parts, RepairKit } from '../looks';
import { TONE } from '../tones';
import { BODY } from './figure';
import type { Side } from './figure';

type Rgb = readonly [number, number, number];
type Profile = readonly Key<number>[];

interface Band {
  readonly from: number;
  readonly to: number;
  readonly tone: Rgb;
}

interface Sleeve {
  readonly from: number;
  readonly to: number;
  readonly radius: Profile;
  readonly folds: Profile;
  readonly broad: number;
  readonly look: 'cloth' | 'canvas';
  readonly pleat: {
    readonly at: number;
    readonly reach: number;
    readonly pitch: number;
    readonly height: number;
  };
  readonly step: number;
  readonly cols: number;
  readonly bands?: readonly Band[];
  readonly seams?: readonly number[];
}

const RED: Rgb = [0.52, 0.012, 0.035];
const PALE: Rgb = [0.78, 0.77, 0.95];
const WHITE: Rgb = [1, 1, 1];
const STITCH: Rgb = [0.74, 0.73, 0.7];
const STITCH_WIDTH = 0.0016;
const HEM = 0.006;
const USUAL_BEND = { arm: 0.7, leg: 0.4 } as const;
const ARM_LENGTH = BODY.upperArm + BODY.forearm;
const FOLD_TURNS = 2;
const CUFF = { up: 0.075, down: 0.026 } as const;
const LIMB_PATH = straightPath(1);
const NO_PLEAT = { at: 0, reach: 1, pitch: 0.02, height: 0 } as const;

const ARM: readonly Sleeve[] = [
  {
    from: -0.075,
    to: 0.235,
    radius: [
      [-0.075, 0.125],
      [-0.02, 0.138],
      [0.06, 0.126],
      [0.14, 0.112],
      [0.235, 0.1],
    ],
    folds: [
      [0, 0.9],
      [0.1, 0.35],
      [0.235, 0.2],
    ],
    broad: 1.5,
    look: 'canvas',
    pleat: NO_PLEAT,
    step: 0.0055,
    cols: 72,
    seams: [0.1, 0.222],
  },
  {
    from: 0.2,
    to: 0.415,
    radius: [
      [0.2, 0.088],
      [0.25, 0.094],
      [0.3, 0.0965],
      [0.35, 0.092],
      [0.415, 0.082],
    ],
    folds: [[0, 0.8]],
    broad: 0,
    look: 'cloth',
    pleat: { at: 0.3, reach: 0.1, pitch: 0.0135, height: 0.0062 },
    step: 0.0024,
    cols: 80,
  },
  {
    from: 0.372,
    to: 0.548,
    radius: [
      [0.372, 0.0905],
      [0.42, 0.0935],
      [0.5, 0.089],
      [0.548, 0.0855],
    ],
    folds: [[0, 0.15]],
    broad: 0.85,
    look: 'canvas',
    pleat: NO_PLEAT,
    step: 0.0045,
    cols: 72,
    seams: [0.386, 0.514],
  },
];

const legSleeves = (stripes: boolean): readonly Sleeve[] => [
  {
    from: -0.06,
    to: 0.31,
    radius: [
      [-0.06, 0.125],
      [0.03, 0.134],
      [0.15, 0.13],
      [0.31, 0.119],
    ],
    folds: [
      [0, 1.4],
      [0.17, 1.2],
      [0.2, 0.55],
      [0.27, 0.6],
      [0.31, 0.9],
    ],
    broad: 0.6,
    look: 'cloth',
    pleat: NO_PLEAT,
    step: 0.005,
    cols: 84,
    seams: [0.183, 0.262],
    bands: [
      { from: 0.196, to: 0.217, tone: stripes ? RED : PALE },
      { from: 0.229, to: 0.25, tone: PALE },
    ],
  },
  {
    from: 0.285,
    to: 0.585,
    radius: [
      [0.285, 0.1115],
      [0.36, 0.117],
      [0.44, 0.119],
      [0.52, 0.113],
      [0.585, 0.106],
    ],
    folds: [
      [0.3, 2.1],
      [0.4, 1.8],
      [0.55, 2],
    ],
    broad: 0.5,
    look: 'cloth',
    pleat: { at: 0.42, reach: 0.15, pitch: 0.024, height: 0.0095 },
    step: 0.0038,
    cols: 84,
  },
  {
    from: 0.545,
    to: 0.795,
    radius: [
      [0.545, 0.1125],
      [0.62, 0.114],
      [0.7, 0.104],
      [0.76, 0.0965],
      [0.795, 0.0985],
    ],
    folds: [
      [0.55, 1],
      [0.66, 0.8],
      [0.78, 1.9],
    ],
    broad: 1,
    look: 'cloth',
    pleat: NO_PLEAT,
    step: 0.0048,
    cols: 80,
    seams: [0.56, 0.781],
  },
];

function pleats({ pleat }: Sleeve, distance: number, angle: number, bend: number): number {
  if (!pleat.height) return 0;
  const near = Math.exp(-(((distance - pleat.at) / pleat.reach) ** 2));
  const inside = 0.5 + 0.5 * Math.cos(angle);
  const phase =
    distance / pleat.pitch +
    0.42 * Math.sin(angle * 2 + distance * 31) +
    0.3 * Math.sin(angle * 3 - distance * 47);
  const roll = 1 - Math.abs(Math.sin(phase * Math.PI)) ** 0.8;
  const depth = lerp(0.3, 1, inside * inside) * lerp(0.45, 1, bend);
  return -near * pleat.height * depth * roll + near * inside * bend * 0.006;
}

function sleeveTone(sleeve: Sleeve, distance: number): Rgb {
  if (sleeve.seams?.some((seam) => Math.abs(distance - seam) < STITCH_WIDTH)) return STITCH;
  return sleeve.bands?.find(({ from, to }) => distance >= from && distance <= to)?.tone ?? WHITE;
}

function sleeveGeometry(
  kit: RepairKit,
  sleeve: Sleeve,
  bend: number,
  seed: number,
): BufferGeometry {
  const { from, to } = sleeve;
  return tubeGeometry({
    path: LIMB_PATH,
    from,
    to,
    rows: Math.round(((to - from) / sleeve.step) * kit.detail),
    cols: Math.round(sleeve.cols * kit.detail),
    tile: GATHER_TILE,
    radius: (distance) => {
      const lip = 1 - smoothstep(to - distance, 0, HEM);
      return clampedCurve(sleeve.radius, distance) - lip * lip * HEM;
    },
    height: (distance, angle) => {
      const around = (angle / FULL_TURN) * FOLD_TURNS;
      const cloth = sampleField(
        kit.gathers,
        around + seed * 0.37,
        (distance / GATHER_TILE) * 0.72 + seed * 0.21,
      );
      const loose = clampedCurve(sleeve.folds, distance) * smoothstep(to - distance, 0, 0.03);
      const wide = sampleField(
        kit.crumple,
        angle / FULL_TURN + seed * 0.43,
        distance / CRUMPLE_TILE + seed * 0.27,
      );
      const free = smoothstep(Math.min(to - distance, distance - from), 0, 0.03);
      const seam = Math.min(
        1,
        ...(sleeve.seams ?? []).map((at) => Math.abs(distance - at) / 0.012),
      );
      const sway =
        0.0035 * ripple(Math.sin(angle) * 2.2, distance * 13, Math.cos(angle) * 2.2, seed);
      return (
        cloth * 1.35 * loose * lerp(0.35, 1, seam) +
        wide * 1.9 * sleeve.broad * free * lerp(0.4, 1, seam) +
        sway -
        (1 - seam) * 0.0012 +
        pleats(sleeve, distance, angle, bend)
      );
    },
    shade: (distance) => sleeveTone(sleeve, distance),
  });
}

function addWrist(kit: RepairKit, parts: Parts): void {
  const [from, to] = [ARM_LENGTH - CUFF.up, ARM_LENGTH + CUFF.down];
  const ribbed = tubeGeometry({
    path: LIMB_PATH,
    from,
    to,
    rows: Math.round(36 * kit.detail),
    cols: Math.round(72 * kit.detail),
    tile: GATHER_TILE / 4,
    radius: (distance) => lerp(0.066, 0.041, smoothstep(distance, from + 0.02, to)),
    height: (distance, angle) =>
      0.0012 * Math.sin(angle * 26 + Math.sin(distance * 160) * 0.8) +
      0.003 * Math.sin(distance * 210 + Math.sin(angle * 3) * 0.7),
    shade: () => [0.9, 0.89, 0.86],
  });
  parts.add('cloth', ribbed, TONE.suit);
}

export function addArm(kit: RepairKit, parts: Parts, side: Side): void {
  ARM.forEach((sleeve, i) =>
    parts.add(sleeve.look, sleeveGeometry(kit, sleeve, USUAL_BEND.arm, i * 3 + side), TONE.suit),
  );
  addWrist(kit, parts);
}

export function addLeg(kit: RepairKit, parts: Parts, side: Side, stripes: boolean): void {
  legSleeves(stripes).forEach((sleeve, i) =>
    parts.add(
      sleeve.look,
      sleeveGeometry(kit, sleeve, USUAL_BEND.leg, i * 5 + side * 2),
      TONE.suit,
    ),
  );
}

const BOOT = {
  length: [
    [0, 0.142],
    [0.01, 0.158],
    [0.045, 0.162],
    [0.08, 0.146],
    [0.112, 0.112],
    [0.15, 0.09],
    [0.25, 0.084],
  ],
  width: [
    [0, 0.05],
    [0.01, 0.06],
    [0.045, 0.064],
    [0.08, 0.063],
    [0.112, 0.067],
    [0.15, 0.076],
    [0.25, 0.08],
  ],
  center: [
    [0, 0.052],
    [0.045, 0.054],
    [0.08, 0.04],
    [0.112, 0.012],
    [0.15, 0],
    [0.25, 0],
  ],
  rows: 46,
  cols: 64,
  top: 0.25,
  exponent: 2.35,
  sole: 0.02,
} as const satisfies Record<string, unknown>;

function bootRing(height: number, turn: number, grow: number, out: Vector3): void {
  const { exponent } = BOOT;
  const long = clampedCurve(BOOT.length as Profile, height) + grow;
  const wide = clampedCurve(BOOT.width as Profile, height) + grow;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const r = (Math.abs(c / long) ** exponent + Math.abs(s / wide) ** exponent) ** (-1 / exponent);
  const waist = c < 0 || height > 0.1 ? 1 : 1 - 0.1 * Math.exp(-(((c - 0.15) / 0.25) ** 2));
  out.set(s * r * waist, height, c * r + clampedCurve(BOOT.center as Profile, height));
}

export function addBoot(kit: RepairKit, parts: Parts, side: Side): void {
  const down = new Matrix4().makeTranslation(0, -BODY.ankle, 0);
  const upper = surfaceGeometry({
    rows: Math.round(BOOT.rows * kit.detail),
    cols: Math.round(BOOT.cols * kit.detail),
    closed: true,
    point: (u, v, out) => bootRing(BOOT.sole + u * (BOOT.top - BOOT.sole), v * FULL_TURN, 0, out),
    uv: (u, v) => [v * 2, (u * BOOT.top) / GATHER_TILE],
    height: (u, v) => {
      const y = u * BOOT.top;
      const ankle = Math.exp(-(((y - 0.13) / 0.045) ** 2));
      return (0.35 + ankle * 1.6) * sampleField(kit.gathers, v * 2 + side * 0.3, y * 2.6 + 0.4);
    },
    shade: (u) => (Math.abs(u * BOOT.top - 0.032) < 0.002 ? STITCH : WHITE),
  });
  const sole = surfaceGeometry({
    rows: 5,
    cols: BOOT.cols,
    closed: true,
    point: (u, v, out) => {
      const shrink = u === 0 ? 0 : 1;
      bootRing(0.012, v * FULL_TURN, u > 0.9 ? -0.004 : 0.004, out);
      out.multiplyScalar(shrink).setY(
        clampedCurve(
          [
            [0, 0],
            [0.2, 0],
            [0.4, 0.003],
            [0.9, 0.026],
            [1, 0.029],
          ],
          u,
        ),
      );
    },
    uv: (u, v) => [v, u],
  });
  parts.add('cloth', upper, TONE.suit, down);
  parts.add('rubber', sole, '#8d9092', down);
}

export const onForearm = (along: number, sideways: number, out: number): Matrix4 =>
  new Matrix4().makeTranslation(sideways, BODY.upperArm + along, out);

export function addLoopTab(parts: Parts): void {
  const place = onForearm(0.14, 0, 0.093).multiply(new Matrix4().makeRotationX(Math.PI / 2));
  parts.add(
    'cloth',
    pipe(
      [
        [-0.012, 0, 0],
        [-0.01, 0.011, 0.002],
        [0, 0.015, 0.003],
        [0.01, 0.011, 0.002],
        [0.012, 0, 0],
      ],
      0.0028,
      8,
    ),
    '#d8d2b0',
    place,
  );
}
