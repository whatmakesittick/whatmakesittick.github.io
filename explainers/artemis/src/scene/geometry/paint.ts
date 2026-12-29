import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';
import { FULL_TURN } from '@core/math';
import { seededRandom } from '@core/random';
import { ROCKET } from '../../theme';
import { WORM_HEIGHT, WORM_LENGTH, drawWorm } from './worm';

const ANISOTROPY = 8;

export interface Sheet {
  readonly context: CanvasRenderingContext2D;
  readonly bottom: number;
  readonly top: number;
  readonly round: number;
}

interface SheetPlan {
  readonly bottom: number;
  readonly top: number;
  readonly radius: number;
  readonly width: number;
  readonly height: number;
}

export function paintedSheet(
  { bottom, top, radius, width, height }: SheetPlan,
  paint: (sheet: Sheet) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const round = FULL_TURN * radius;
  if (context) {
    context.setTransform(width / round, 0, 0, -height / (top - bottom), width / 2, height);
    context.translate(0, -bottom);
    paint({ context, bottom, top, round });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = ANISOTROPY;
  return texture;
}

export function band({ context, round }: Sheet, from: number, to: number, color: string): void {
  context.fillStyle = color;
  context.fillRect(-round / 2, from, round, to - from);
}

export function patch(
  { context }: Sheet,
  [x, y]: readonly [number, number],
  [wide, tall]: readonly [number, number],
  color: string,
): void {
  context.fillStyle = color;
  context.fillRect(x - wide / 2, y - tall / 2, wide, tall);
}

export function checker(
  sheet: Sheet,
  [x, y]: readonly [number, number],
  size: number,
  cells = 2,
): void {
  patch(sheet, [x, y], [size, size], ROCKET.white);
  const cell = size / cells;
  for (let row = 0; row < cells; row += 1)
    for (let column = 0; column < cells; column += 1)
      if ((row + column) % 2 === 0)
        patch(
          sheet,
          [x - size / 2 + (column + 0.5) * cell, y - size / 2 + (row + 0.5) * cell],
          [cell, cell],
          ROCKET.check,
        );
}

export function wormUp(
  { context }: Sheet,
  [x, bottom]: readonly [number, number],
  length: number,
): void {
  const scale = length / WORM_LENGTH;
  context.save();
  context.translate(x, bottom);
  context.rotate(Math.PI / 2);
  context.scale(scale, scale);
  context.translate(0, -WORM_HEIGHT / 2);
  context.strokeStyle = ROCKET.worm;
  drawWorm(context);
  context.restore();
}

export function wormAcross(
  { context }: Sheet,
  [x, y]: readonly [number, number],
  length: number,
): void {
  const scale = length / WORM_LENGTH;
  context.save();
  context.translate(x - length / 2, y);
  context.scale(scale, scale);
  context.translate(0, -WORM_HEIGHT / 2);
  context.strokeStyle = ROCKET.worm;
  drawWorm(context);
  context.restore();
}

const FLAG = { stripes: 13, union: 0.4, unionStripes: 7, red: '#b3202e', blue: '#27315f' } as const;

export function flag(sheet: Sheet, [x, y]: readonly [number, number], wide: number): void {
  const { context } = sheet;
  const tall = wide * 0.526;
  const stripe = tall / FLAG.stripes;
  patch(sheet, [x, y], [wide, tall], '#f4f2ee');
  for (let row = 0; row < FLAG.stripes; row += 2)
    patch(sheet, [x, y - tall / 2 + (row + 0.5) * stripe], [wide, stripe], FLAG.red);
  const unionTall = stripe * FLAG.unionStripes;
  const unionWide = wide * FLAG.union;
  const left = x - wide / 2;
  const roof = y + tall / 2;
  patch(sheet, [left + unionWide / 2, roof - unionTall / 2], [unionWide, unionTall], FLAG.blue);
  context.fillStyle = '#f4f2ee';
  for (let row = 0; row < 9; row += 1)
    for (let column = 0; column < (row % 2 ? 5 : 6); column += 1) {
      const across = left + (unionWide * (column + (row % 2 ? 1 : 0.5))) / 6;
      context.beginPath();
      context.arc(across, roof - (unionTall * (row + 0.7)) / 9.4, stripe * 0.3, 0, FULL_TURN);
      context.fill();
    }
}

export function streaks(
  { context, round }: Sheet,
  [from, to]: readonly [number, number],
  count: number,
  tones: readonly string[],
  seed: number,
): void {
  const random = seededRandom(seed);
  for (let index = 0; index < count; index += 1) {
    const x = (random() - 0.5) * round;
    const y = from + random() * (to - from);
    const tall = 0.6 + random() ** 2 * 7;
    context.fillStyle = tones[Math.floor(random() * tones.length)];
    context.fillRect(x, y, 0.03 + random() * 0.16, Math.min(tall, to - y));
  }
}

export function plainTexture(texture: CanvasTexture): CanvasTexture {
  texture.colorSpace = NoColorSpace;
  return texture;
}
