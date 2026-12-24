import type { MeshStandardMaterialParameters, Texture } from 'three';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import { noiseTile } from '../geometry/noise';
import type { PartContext } from './context';
import { computedSheet, drawnSheet, sheet } from './sheets';
import type { Pen, Texel } from './sheets';
import { clothHeight, squareSheet, withAxesSwapped } from './skins';

export const QUILT_TILE = 3.6;
const QUILT_BUMP = 2.6;

const CREAMS: readonly Texel[] = [
  [204, 198, 181],
  [196, 191, 176],
  [188, 185, 173],
  [209, 204, 190],
  [182, 173, 152],
  [195, 193, 184],
  [174, 171, 159],
  [199, 188, 163],
];
const DARK_QUILTS: readonly Texel[] = [
  [142, 137, 122],
  [150, 139, 114],
  [128, 129, 122],
];
const DARK_SHARE = 0.08;
const STAIN = { clean: 0.1, slope: 2.3 } as const;

function edges(random: Random, count: number, unevenness: number): readonly number[] {
  const widths = Array.from({ length: count }, () => 1 + (random() * 2 - 1) * unevenness);
  const total = widths.reduce((sum, width) => sum + width, 0);
  let sum = 0;
  return [0, ...widths.map((width) => (sum += width / total))];
}

function cellAt(borders: readonly number[], t: number): number {
  let cell = 0;
  while (cell < borders.length - 2 && t >= borders[cell + 1]) cell += 1;
  return cell;
}

interface QuiltRow {
  readonly shift: number;
  readonly borders: readonly number[];
  readonly colours: readonly Texel[];
}

export function* prepareQuilt(context: PartContext): Steps<void> {
  const random = seededRandom(1971);
  const rows = edges(random, 5, 0.75);
  const quilts: QuiltRow[] = rows.slice(1).map(() => {
    const borders = edges(random, 2 + Math.floor(random() * 3), 0.7);
    const colours = borders.map(() => {
      const palette = random() < DARK_SHARE ? DARK_QUILTS : CREAMS;
      return palette[Math.floor(random() * palette.length)];
    });
    return { shift: random(), borders, colours };
  });
  const square = squareSheet(context);
  const { size } = square;
  const soot = yield* noiseTile(size, { seed: 31, periodU: 2, octaves: 5, gain: 0.55 });
  const streak = yield* noiseTile(size, { seed: 47, periodU: 14, periodV: 2, octaves: 3 });
  const fold = yield* noiseTile(size, { seed: 52, periodU: 7, octaves: 4, ridged: true });
  const warp = yield* noiseTile(size, { seed: 63, periodU: 5, octaves: 3 });
  const aside = Math.round(size * 0.4);
  yield* computedSheet(context, 'quilt', square, (u, v, at): Texel => {
    const x = at % size;
    const further = warp.values[at - x + ((x + aside) % size)];
    const bent = Math.min(0.9999, Math.max(0, v + warp.values[at] * 0.03 * Math.sin(v * Math.PI)));
    const row = cellAt(rows, bent);
    const { shift, borders, colours } = quilts[row];
    const across = (u + shift + withAxesSwapped(warp, at) * 0.02 + 1) % 1;
    const column = cellAt(borders, across);
    const edge = Math.min(
      across - borders[column],
      borders[column + 1] - across,
      bent - rows[row],
      rows[row + 1] - bent,
    );
    const worn = 0.24 + 0.4 * Math.max(0, further + 0.45);
    const seam = Math.exp(-((edge * 230) ** 2)) * worn;
    const sag = Math.exp(-edge * 26) * 0.2;
    const stain = Math.max(0, soot.values[at] - STAIN.clean) * STAIN.slope;
    const dirt = Math.min(0.75, stain) + Math.max(0, streak.values[at]) * 0.16;
    const light = 1.04 + fold.values[at] * 0.2 - seam - sag - dirt * 0.75;
    const [r, g, b] = colours[column];
    return [r * light + dirt * 14, g * light + dirt * 2, b * light - dirt * 20];
  });
}

const CELL_SHEET = { width: 256, height: 256 } as const;
const CELL_GRID = 16;

function drawGrid(
  pen: Pen,
  base: Texel,
  spread: number,
  thin: string,
  thick: string,
  seed: number,
): void {
  const { width } = CELL_SHEET;
  const random = seededRandom(seed);
  const cell = width / CELL_GRID;
  for (let i = 0; i < CELL_GRID ** 2; i += 1) {
    const shade = 1 + (random() * 2 - 1) * spread;
    const [r, g, b] = base.map((value) => Math.round(value * shade));
    pen.fillStyle = `rgb(${r},${g},${b})`;
    pen.fillRect((i % CELL_GRID) * cell, Math.floor(i / CELL_GRID) * cell, cell, cell);
  }
  for (let i = 0; i < CELL_GRID; i += 1) {
    const wide = i % 4 === 0;
    pen.fillStyle = wide ? thick : thin;
    const line = wide ? 2.5 : 1;
    pen.fillRect(i * cell, 0, line, width);
    pen.fillRect(0, i * cell, width, line);
  }
}

export function hullCells(context: PartContext): Texture {
  return drawnSheet(context, 'hullCells', CELL_SHEET, (pen) =>
    drawGrid(pen, [44, 62, 98], 0.2, 'rgba(120,142,178,0.35)', 'rgba(152,166,188,0.75)', 5),
  );
}

export function hullCellBacks(context: PartContext): Texture {
  return drawnSheet(context, 'hullCellBacks', CELL_SHEET, (pen) =>
    drawGrid(pen, [138, 112, 72], 0.12, 'rgba(96,74,44,0.5)', 'rgba(226,206,160,0.9)', 6),
  );
}

export function quiltParameters(context: PartContext): MeshStandardMaterialParameters {
  const map = sheet(context, 'quilt');
  return context.software ? { map } : { map, bumpMap: clothHeight(context), bumpScale: QUILT_BUMP };
}
