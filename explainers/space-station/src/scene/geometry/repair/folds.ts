import { FULL_TURN, lerp, wrapInto } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';

export type Range = readonly [min: number, max: number];

export interface FoldStyle {
  readonly seed: number;
  readonly count: number;
  readonly length: Range;
  readonly reach: Range;
  readonly height: Range;
  readonly crest: number;
  readonly heading: number;
  readonly spread: number;
  readonly bend: number;
  readonly dents: number;
}

export interface HeightField {
  readonly size: number;
  readonly data: Float32Array;
}

interface Fold {
  readonly x: number;
  readonly y: number;
  readonly cos: number;
  readonly sin: number;
  readonly half: number;
  readonly reach: number;
  readonly skew: number;
  readonly height: number;
  readonly bend: number;
}

const MAX_SKEW = 0.45;

const pick = (random: Random, [min, max]: Range): number => lerp(min, max, random());

function drawFold(random: Random, style: FoldStyle): Fold {
  const angle = style.heading + (random() - 0.5) * style.spread;
  const sign = random() < style.dents ? -1 : 1;
  return {
    x: random(),
    y: random(),
    cos: Math.cos(angle),
    sin: Math.sin(angle),
    half: pick(random, style.length) / 2,
    reach: pick(random, style.reach),
    skew: (random() * 2 - 1) * MAX_SKEW,
    height: sign * pick(random, style.height),
    bend: (random() * 2 - 1) * style.bend,
  };
}

function pressFold({ size, data }: HeightField, fold: Fold, crest: number): void {
  const wide = fold.reach * (1 + MAX_SKEW) + Math.abs(fold.bend);
  const spanX = Math.abs(fold.cos) * fold.half + Math.abs(fold.sin) * wide;
  const spanY = Math.abs(fold.sin) * fold.half + Math.abs(fold.cos) * wide;
  const [left, right] = [fold.x - spanX, fold.x + spanX].map((edge) => Math.round(edge * size));
  const [low, high] = [fold.y - spanY, fold.y + spanY].map((edge) => Math.round(edge * size));
  for (let row = low; row <= high; row += 1) {
    const dy = row / size - fold.y;
    const line = wrapInto(row, size) * size;
    for (let column = left; column <= right; column += 1) {
      const dx = column / size - fold.x;
      const along = (dx * fold.cos + dy * fold.sin) / fold.half;
      if (along <= -1 || along >= 1) continue;
      const across = dy * fold.cos - dx * fold.sin + fold.bend * along * along;
      const reach = fold.reach * (1 + Math.sign(across) * fold.skew);
      const away = (Math.sqrt(across * across + crest * crest) - crest) / reach;
      if (away >= 1) continue;
      const fade = 1 - along * along;
      data[line + wrapInto(column, size)] += fold.height * (1 - away) ** 2 * fade * fade;
    }
  }
}

export function foldField(size: number, styles: readonly FoldStyle[]): HeightField {
  const field = { size, data: new Float32Array(size * size) };
  styles.forEach((style) => {
    const random = seededRandom(style.seed);
    for (let i = 0; i < style.count; i += 1) pressFold(field, drawFold(random, style), style.crest);
  });
  return field;
}

export function sampleField({ size, data }: HeightField, u: number, v: number): number {
  const x = wrapInto(u, 1) * size;
  const y = wrapInto(v, 1) * size;
  const column = Math.floor(x);
  const row = Math.floor(y);
  const at = (dx: number, dy: number) => data[((row + dy) % size) * size + ((column + dx) % size)];
  const fx = x - column;
  const fy = y - row;
  return lerp(lerp(at(0, 0), at(1, 0), fx), lerp(at(0, 1), at(1, 1), fx), fy);
}

export function ripple(x: number, y: number, z: number, seed: number): number {
  return (
    (Math.sin(x * 1.7 + y * 2.3 + seed) +
      Math.sin(y * 1.9 - z * 2.6 + seed * 2.1) +
      Math.sin(z * 2.1 + x * 2.9 + seed * 3.7)) /
    3
  );
}

export const ANY_HEADING = FULL_TURN / 2;
