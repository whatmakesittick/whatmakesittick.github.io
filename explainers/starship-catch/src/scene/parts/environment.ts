import { CanvasTexture, EquirectangularReflectionMapping, SRGBColorSpace } from 'three';
import type { Texture } from 'three';
import { FULL_TURN } from '@core/math';
import type { ResourceTracker } from '@core/scene/resources';
import type { Point } from '../../ids';
import { SUN, THEME, sunDirection } from '../../theme';

interface Stop {
  at: number;
  color: string;
}

const SIZE = { width: 512, height: 256 } as const;
const HORIZON_Y = SIZE.height / 2;
const SKY: readonly Stop[] = [
  { at: 0, color: THEME.skyZenith },
  { at: 0.7, color: THEME.skyHorizon },
  { at: 1, color: THEME.haze },
];
const LAND: readonly Stop[] = [
  { at: 0, color: THEME.haze },
  { at: 0.12, color: THEME.ground },
  { at: 1, color: '#2b2620' },
];
const SEA: readonly Stop[] = [
  { at: 0, color: THEME.haze },
  { at: 0.1, color: THEME.sea },
  { at: 1, color: '#0d1a24' },
];
const SEA_SPAN = 0.5;
const GLOW = { width: 0.4, height: 0.3, alpha: 0.6 } as const;
const SUN_DISC = { radius: 18, haloStop: 0.25 } as const;
const WRAP = [-1, 0, 1] as const;

export function equirectSpot(direction: Point): readonly [x: number, y: number] {
  const [x, y, z] = direction;
  const length = Math.hypot(x, y, z);
  const u = Math.atan2(z, x) / FULL_TURN + 0.5;
  const v = Math.asin(y / length) / Math.PI + 0.5;
  return [u * SIZE.width, (1 - v) * SIZE.height];
}

function gradient(
  context: CanvasRenderingContext2D,
  from: number,
  to: number,
  stops: readonly Stop[],
): CanvasGradient {
  const fill = context.createLinearGradient(0, from, 0, to);
  stops.forEach(({ at, color }) => fill.addColorStop(at, color));
  return fill;
}

function band(context: CanvasRenderingContext2D, from: number, to: number, stops: readonly Stop[]) {
  context.fillStyle = gradient(context, from, to, stops);
  context.fillRect(0, from, SIZE.width, to - from);
}

function seaBand(context: CanvasRenderingContext2D): void {
  const centre = SIZE.width / 2;
  const half = (SEA_SPAN * SIZE.width) / 2;
  context.fillStyle = gradient(context, HORIZON_Y, SIZE.height, SEA);
  context.fillRect(centre - half, HORIZON_Y, 2 * half, HORIZON_Y);
}

function radial(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  stops: readonly Stop[],
): void {
  const fill = context.createRadialGradient(x, y, 0, x, y, radius);
  stops.forEach(({ at, color }) => fill.addColorStop(at, color));
  context.fillStyle = fill;
  context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

function sunGlow(context: CanvasRenderingContext2D, x: number, y: number): void {
  const radius = GLOW.width * SIZE.width;
  context.save();
  context.globalAlpha = GLOW.alpha;
  context.translate(x, y);
  context.scale(1, (GLOW.height * SIZE.height) / radius);
  context.translate(-x, -y);
  radial(context, x, y, radius, [
    { at: 0, color: THEME.sun },
    { at: 1, color: 'rgba(0, 0, 0, 0)' },
  ]);
  context.restore();
  radial(context, x, y, SUN_DISC.radius, [
    { at: 0, color: '#ffffff' },
    { at: SUN_DISC.haloStop, color: THEME.sun },
    { at: 1, color: 'rgba(0, 0, 0, 0)' },
  ]);
}

function paint(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  band(context, 0, HORIZON_Y, SKY);
  band(context, HORIZON_Y, SIZE.height, LAND);
  seaBand(context);
  const [sunX, sunY] = equirectSpot(sunDirection(SUN));
  WRAP.forEach((turn) => sunGlow(context, sunX + turn * SIZE.width, sunY));
}

export function skyEnvironment(tracker: ResourceTracker): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE.width;
  canvas.height = SIZE.height;
  paint(canvas);
  const texture = tracker.track(new CanvasTexture(canvas));
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
