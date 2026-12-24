import type { Texture } from 'three';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import { noiseAt, noiseTile } from '../geometry/noise';
import type { NoiseTile } from '../geometry/noise';
import type { PartContext } from './context';
import { computedSheet, drawnSheet, grey, sheet } from './sheets';
import type { Pen, Texel } from './sheets';

const PLATE_ATLAS = 4;
const PLATE_SHEET = { width: 1024, height: 1024 } as const;
const PLATE = PLATE_SHEET.width / PLATE_ATLAS;
const PLATE_SEED = 11;

interface PlateLevels {
  readonly base: number;
  readonly spread: number;
  readonly seam: number;
  readonly edge: number;
  readonly bolt: number;
  readonly strap: number;
  readonly mark: number;
  readonly recess: number;
}

const PLATE_COLOUR: PlateLevels = {
  base: 214,
  spread: 14,
  seam: 74,
  edge: 236,
  bolt: 120,
  strap: 232,
  mark: 58,
  recess: 168,
};
const PLATE_HEIGHT: PlateLevels = {
  base: 128,
  spread: 0,
  seam: 40,
  edge: 134,
  bolt: 176,
  strap: 178,
  mark: 128,
  recess: 96,
};

const SEAM = 3;
const BOLT_INSET = 11;
const BOLT_STEP = 13;

function bolts(pen: Pen, level: number, x0: number, y0: number, x1: number, y1: number): void {
  const count = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / BOLT_STEP));
  pen.fillStyle = grey(level);
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    pen.fillRect(x0 + (x1 - x0) * t - 1, y0 + (y1 - y0) * t - 1, 2.4, 2.4);
  }
}

function plateFrame(pen: Pen, levels: PlateLevels, random: Random): void {
  pen.fillStyle = grey(levels.base + (random() * 2 - 1) * levels.spread);
  pen.fillRect(0, 0, PLATE, PLATE);
  pen.strokeStyle = grey(levels.seam);
  pen.lineWidth = SEAM * 2;
  pen.strokeRect(0, 0, PLATE, PLATE);
  pen.strokeStyle = grey(levels.edge, 0.7);
  pen.lineWidth = 1.5;
  pen.strokeRect(SEAM + 1, SEAM + 1, PLATE - 2 * SEAM - 2, PLATE - 2 * SEAM - 2);
  const far = PLATE - BOLT_INSET;
  bolts(pen, levels.bolt, BOLT_INSET, BOLT_INSET, far, BOLT_INSET);
  bolts(pen, levels.bolt, BOLT_INSET, far, far, far);
  bolts(pen, levels.bolt, BOLT_INSET, BOLT_INSET, BOLT_INSET, far);
  bolts(pen, levels.bolt, far, BOLT_INSET, far, far);
}

function strapPair(pen: Pen, levels: PlateLevels, random: Random): void {
  const x = PLATE * (0.25 + random() * 0.4);
  pen.fillStyle = grey(levels.strap);
  pen.fillRect(x, SEAM, 9, PLATE - SEAM * 2);
  pen.fillRect(x + 26, SEAM, 9, PLATE - SEAM * 2);
  bolts(pen, levels.bolt, x + 17, BOLT_INSET, x + 17, PLATE - BOLT_INSET);
}

function roundPort(pen: Pen, levels: PlateLevels, random: Random): void {
  const x = PLATE * (0.35 + random() * 0.3);
  const y = PLATE * (0.35 + random() * 0.3);
  const ring = (radius: number, level: number): void => {
    pen.fillStyle = grey(level);
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
    pen.fill();
  };
  ring(17, levels.edge);
  ring(12, levels.recess);
  ring(5, levels.mark);
}

function accessDoor(pen: Pen, levels: PlateLevels, random: Random): void {
  const width = PLATE * (0.3 + random() * 0.3);
  const height = PLATE * (0.2 + random() * 0.3);
  const x = (PLATE - width) * (0.3 + random() * 0.4);
  const y = (PLATE - height) * (0.3 + random() * 0.4);
  pen.fillStyle = grey(levels.recess);
  pen.fillRect(x, y, width, height);
  pen.strokeStyle = grey(levels.seam);
  pen.lineWidth = 2;
  pen.strokeRect(x, y, width, height);
  bolts(pen, levels.bolt, x + 6, y + 6, x + width - 6, y + 6);
  bolts(pen, levels.bolt, x + 6, y + height - 6, x + width - 6, y + height - 6);
}

function ribs(pen: Pen, levels: PlateLevels): void {
  pen.fillStyle = grey(levels.strap, 0.8);
  for (let i = 1; i < 5; i += 1)
    pen.fillRect(BOLT_INSET * 2, (PLATE * i) / 5, PLATE - BOLT_INSET * 4, 4);
}

function lettering(pen: Pen, levels: PlateLevels, random: Random): void {
  pen.fillStyle = grey(levels.mark, 0.85);
  const x = PLATE * (0.15 + random() * 0.5);
  const y = PLATE * (0.2 + random() * 0.5);
  for (let i = 0; i < 7; i += 1) pen.fillRect(x + i * 5, y, 3, 6 + (i % 3));
  pen.beginPath();
  pen.moveTo(x, y + 24);
  pen.lineTo(x + 12, y + 18);
  pen.lineTo(x + 12, y + 30);
  pen.fill();
  pen.fillRect(x + 12, y + 22, 12, 4);
}

function drawPlates(pen: Pen, levels: PlateLevels): void {
  const random = seededRandom(PLATE_SEED);
  for (let i = 0; i < PLATE_ATLAS ** 2; i += 1) {
    pen.save();
    pen.translate((i % PLATE_ATLAS) * PLATE, Math.floor(i / PLATE_ATLAS) * PLATE);
    pen.beginPath();
    pen.rect(0, 0, PLATE, PLATE);
    pen.clip();
    plateFrame(pen, levels, random);
    if (i % 4 === 1) strapPair(pen, levels, random);
    if (i % 5 === 2) roundPort(pen, levels, random);
    if (i % 6 === 3) accessDoor(pen, levels, random);
    if (i % 7 === 4) ribs(pen, levels);
    if (i % 3 === 0) lettering(pen, levels, random);
    pen.restore();
  }
}

export function plateColour(context: PartContext): Texture {
  return drawnSheet(context, 'plate', PLATE_SHEET, (pen) => drawPlates(pen, PLATE_COLOUR));
}

export function plateHeight(context: PartContext): Texture {
  return drawnSheet(
    context,
    'plateHeight',
    PLATE_SHEET,
    (pen) => drawPlates(pen, PLATE_HEIGHT),
    false,
  );
}

const SHEET_SIZE = { software: 256, full: 512 } as const;
const QUILTS = 5;

export function squareSheet({ software }: PartContext): {
  width: number;
  height: number;
  size: number;
} {
  const size = software ? SHEET_SIZE.software : SHEET_SIZE.full;
  return { width: size, height: size, size };
}

function quiltSeam(u: number, v: number, count: number): number {
  const near = (t: number): number => Math.abs(t * count - Math.round(t * count)) / count;
  return Math.exp(-((Math.min(near(u), near(v)) * 90) ** 2));
}

export const withAxesSwapped = ({ size, values }: NoiseTile, at: number): number =>
  values[(at % size) * size + Math.floor(at / size)];

function* creases(size: number, seed: number): Steps<Float32Array> {
  const warp = yield* noiseTile(size, { seed, periodU: 3, octaves: 2 });
  const folds = yield* noiseTile(size, {
    seed: seed + 9,
    periodU: 5,
    octaves: 4,
    ridged: true,
    gain: 0.55,
  });
  const bent = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const at = y * size + x;
      bent[at] = noiseAt(
        folds,
        (x + 0.5) / size + warp.values[at] * 0.09,
        (y + 0.5) / size + withAxesSwapped(warp, at) * 0.09,
      );
    }
    if (y % CREASE_ROWS === CREASE_ROWS - 1) yield;
  }
  return bent;
}

const CREASE_ROWS = 64;

function* clothSheets(context: PartContext): Steps<void> {
  const square = squareSheet(context);
  const fold = yield* creases(square.size, 20);
  const stain = yield* noiseTile(square.size, { seed: 40, periodU: 3, octaves: 4 });
  yield* computedSheet(context, 'cloth', square, (u, v, at): Texel => {
    const dirt = Math.max(0, stain.values[at]);
    const level = 230 + fold[at] * 24 - quiltSeam(u, v, QUILTS) * 46;
    return [level - dirt * 48, level - 3 - dirt * 60, level - 9 - dirt * 82];
  });
  if (context.software) return;
  yield* computedSheet(
    context,
    'clothHeight',
    square,
    (u, v, at): Texel => {
      const level = 128 + fold[at] * 86 - quiltSeam(u, v, QUILTS) * 60;
      return [level, level, level];
    },
    false,
  );
}

export const clothColour = (context: PartContext): Texture => sheet(context, 'cloth');
export const clothHeight = (context: PartContext): Texture => sheet(context, 'clothHeight');

const PATCH_COLOURS: readonly Texel[] = [
  [186, 176, 152],
  [168, 164, 146],
  [150, 152, 140],
  [198, 191, 172],
  [134, 128, 110],
  [176, 158, 126],
  [112, 110, 100],
  [160, 166, 160],
];
const PATCHES = { across: 5, along: 6 } as const;
const BLACK_PATCH: Texel = [44, 42, 40];
const BLACK_SHARE = 0.06;

function* patchworkSheet(context: PartContext): Steps<void> {
  const random = seededRandom(77);
  const picks = Array.from({ length: PATCHES.across * PATCHES.along }, () => {
    const pick = random();
    if (pick < BLACK_SHARE) return BLACK_PATCH;
    return PATCH_COLOURS[Math.floor(random() * PATCH_COLOURS.length)];
  });
  const offsets = Array.from({ length: PATCHES.along }, () => random());
  const square = squareSheet(context);
  const soot = yield* noiseTile(square.size, { seed: 91, periodU: 4, octaves: 4 });
  const fold = yield* creases(square.size, 60);
  yield* computedSheet(context, 'patchwork', square, (u, v, at): Texel => {
    const row = Math.min(PATCHES.along - 1, Math.floor(v * PATCHES.along));
    const across = ((u + offsets[row]) % 1) * PATCHES.across;
    const colour = picks[row * PATCHES.across + (Math.floor(across) % PATCHES.across)];
    const edge = Math.min(across % 1, 1 - (across % 1)) / PATCHES.across;
    const rung = (v * PATCHES.along) % 1;
    const border = Math.min(edge, Math.min(rung, 1 - rung) / PATCHES.along);
    const seam = Math.exp(-((border * 130) ** 2));
    const shade = 0.92 + fold[at] * 0.16 - seam * 0.4 - Math.max(0, soot.values[at]) * 0.5;
    const rust = Math.max(0, withAxesSwapped(soot, at) - 0.12) * 90;
    return [colour[0] * shade + rust * 0.5, colour[1] * shade, colour[2] * shade - rust * 0.6];
  });
}

export const patchworkColour = (context: PartContext): Texture => sheet(context, 'patchwork');

const RADIATOR_SHEET = { width: 512, height: 448 } as const;
const TUBES = 22;
const SLOTS: readonly (readonly [number, number])[] = [
  [0.09, 0.08],
  [0.13, 0.08],
  [0.87, 0.08],
  [0.91, 0.08],
  [0.09, 0.92],
  [0.13, 0.92],
  [0.87, 0.92],
  [0.91, 0.92],
];

export function radiatorColour(context: PartContext): Texture {
  const { width, height } = RADIATOR_SHEET;
  return drawnSheet(context, 'radiator', RADIATOR_SHEET, (pen) => {
    pen.fillStyle = '#eef1f4';
    pen.fillRect(0, 0, width, height);
    const random = seededRandom(5);
    for (let i = 0; i < 26; i += 1) {
      pen.fillStyle = random() > 0.5 ? grey(255, 0.1) : 'rgba(196,190,176,0.07)';
      const x = random() * width;
      pen.fillRect(x, random() * height * 0.6, 6 + random() * 50, height * (0.2 + random() * 0.5));
    }
    pen.fillStyle = 'rgba(120,134,150,0.1)';
    for (let i = 1; i < TUBES; i += 1) pen.fillRect((width * i) / TUBES, 0, 1.5, height);
    pen.strokeStyle = 'rgba(92,98,106,0.75)';
    pen.lineWidth = 5;
    pen.strokeRect(0, 0, width, height);
    pen.fillStyle = '#17181a';
    SLOTS.forEach(([x, y]) => pen.fillRect(x * width - 3, y * height - 11, 6, 22));
  });
}

const WEAR_SHEET = { width: 256, height: 256 } as const;

function* wearSheet(context: PartContext): Steps<void> {
  const { width: size } = WEAR_SHEET;
  const blotch = yield* noiseTile(size, { seed: 150, periodU: 3, octaves: 5, gain: 0.6 });
  const scratch = yield* noiseTile(size, { seed: 160, periodU: 2, periodV: 40, octaves: 2 });
  yield* computedSheet(context, 'wear', WEAR_SHEET, (_u, _v, at): Texel => {
    const level = 238 + blotch.values[at] * 46 + scratch.values[at] * 9;
    const grime = Math.max(0, withAxesSwapped(blotch, at) - 0.1) * 60;
    return [level - grime * 0.6, level - grime * 0.8, level - grime * 1.15];
  });
}

export const wearColour = (context: PartContext): Texture => sheet(context, 'wear');

export function* prepareComputedSheets(context: PartContext): Steps<void> {
  yield* wearSheet(context);
  yield* clothSheets(context);
  yield* patchworkSheet(context);
}

const CELL_SHEET = { width: 512, height: 512 } as const;
export const CELL_ROWS = 8;
const CELL_COLUMNS = 7;
const CELLS_PER_COLUMN = 7;
const CELLS_PER_ROW = 4;

interface CellInk {
  readonly base: Texel;
  readonly spread: Texel;
  readonly fine: string;
  readonly line: string;
  readonly lineWidth: number;
  readonly seed: number;
}

function drawCells(pen: Pen, ink: CellInk): void {
  const { width, height } = CELL_SHEET;
  const random = seededRandom(ink.seed);
  const cellWidth = width / (CELL_COLUMNS * CELLS_PER_COLUMN);
  const cellHeight = height / (CELL_ROWS * CELLS_PER_ROW);
  const strings = Array.from({ length: CELL_ROWS * 2 * CELL_COLUMNS }, () => random() ** 2);
  for (let y = 0; y < CELL_ROWS * CELLS_PER_ROW; y += 1) {
    for (let x = 0; x < CELL_COLUMNS * CELLS_PER_COLUMN; x += 1) {
      const string = Math.floor(y / 2) * CELL_COLUMNS + Math.floor(x / CELLS_PER_COLUMN);
      const t = strings[string % strings.length] * 0.45 + random() * random() * 0.35;
      const [r, g, b] = ink.base.map((value, axis) => Math.round(value + ink.spread[axis] * t));
      pen.fillStyle = `rgb(${r},${g},${b})`;
      pen.fillRect(x * cellWidth, y * cellHeight, cellWidth + 1, cellHeight + 1);
    }
  }
  pen.fillStyle = ink.fine;
  for (let y = 0; y < CELL_ROWS * CELLS_PER_ROW; y += 1) pen.fillRect(0, y * cellHeight, width, 1);
  for (let x = 0; x < CELL_COLUMNS * CELLS_PER_COLUMN; x += 1)
    pen.fillRect(x * cellWidth, 0, 1, height);
  pen.fillStyle = ink.line;
  const half = ink.lineWidth / 2;
  for (let y = 0; y <= CELL_ROWS; y += 1)
    pen.fillRect(0, (y * height) / CELL_ROWS - half, width, ink.lineWidth);
  for (let x = 0; x <= CELL_COLUMNS; x += 1)
    pen.fillRect((x * width) / CELL_COLUMNS - half, 0, ink.lineWidth, height);
}

export type CellKind = 'wingFront' | 'wingBack' | 'rollOut' | 'russian';

const CELL_INKS: Readonly<Record<CellKind, CellInk>> = {
  wingFront: {
    base: [15, 15, 20],
    spread: [36, 33, 48],
    fine: 'rgba(150,146,140,0.24)',
    line: 'rgb(186,180,164)',
    lineWidth: 2.4,
    seed: 3,
  },
  wingBack: {
    base: [104, 44, 17],
    spread: [70, 40, 14],
    fine: 'rgba(214,132,50,0.42)',
    line: 'rgb(226,146,58)',
    lineWidth: 4,
    seed: 4,
  },
  rollOut: {
    base: [22, 15, 13],
    spread: [24, 16, 14],
    fine: 'rgba(158,132,114,0.36)',
    line: 'rgba(176,142,116,0.7)',
    lineWidth: 2,
    seed: 6,
  },
  russian: {
    base: [22, 44, 104],
    spread: [18, 30, 46],
    fine: 'rgba(110,146,210,0.22)',
    line: 'rgba(132,160,206,0.6)',
    lineWidth: 2,
    seed: 8,
  },
};

export function cellColour(context: PartContext, kind: CellKind): Texture {
  return drawnSheet(context, kind, CELL_SHEET, (pen) => drawCells(pen, CELL_INKS[kind]));
}
