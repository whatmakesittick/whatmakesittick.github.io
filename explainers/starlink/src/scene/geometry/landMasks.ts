import { CanvasTexture, NoColorSpace, RGFormat, RepeatWrapping, SRGBColorSpace } from 'three';
import type { LonLat } from '@core/earth/earthData';
import { toRadians } from '@core/math';
import type { Steps } from '@core/scene/pacing';

export interface MapWindow {
  readonly west: number;
  readonly east: number;
  readonly south: number;
  readonly north: number;
}

export const WHOLE_WORLD: MapWindow = { west: -180, east: 180, south: -90, north: 90 };
export const NORTH_ATLANTIC: MapWindow = { west: -82, east: 16, south: 26, north: 67 };

const MASK_SIZE = { width: 2048, height: 1024 } as const;
const BIOME_SIZE = { width: 512, height: 256 } as const;
const LAND = '#ff0000';
const ANISOTROPY = 8;
const LEVELS = 255;

interface MaskPlan {
  readonly window: MapWindow;
  readonly shoreWidths: readonly number[];
}

export const MASK_PLANS = {
  world: { window: WHOLE_WORLD, shoreWidths: [14, 9, 5, 2] },
  detail: { window: NORTH_ATLANTIC, shoreWidths: [66, 46, 30, 17, 8, 3] },
} as const satisfies Record<string, MaskPlan>;

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function outlineOf(
  rings: readonly (readonly LonLat[])[],
  { west, east, south, north }: MapWindow,
  { width, height }: HTMLCanvasElement,
): Path2D {
  const path = new Path2D();
  const across = width / (east - west);
  const down = height / (north - south);
  rings.forEach((ring) => {
    ring.forEach(([lonE, latN], order) => {
      const spot = [(lonE - west) * across, (north - latN) * down] as const;
      if (order === 0) path.moveTo(...spot);
      else path.lineTo(...spot);
    });
    path.closePath();
  });
  return path;
}

function drawNow(context: CanvasRenderingContext2D): void {
  context.getImageData(0, 0, 1, 1);
}

export function* landMask(
  rings: readonly (readonly LonLat[])[],
  { window, shoreWidths }: MaskPlan,
  software: boolean,
): Steps<CanvasTexture> {
  const shrink = software ? 2 : 1;
  const canvas = canvasOf(MASK_SIZE.width / shrink, MASK_SIZE.height / shrink);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (context) {
    const outline = outlineOf(rings, window, canvas);
    context.fillStyle = LAND;
    context.fill(outline, 'evenodd');
    drawNow(context);
    context.globalCompositeOperation = 'lighten';
    context.lineJoin = 'round';
    for (const [order, width] of shoreWidths.entries()) {
      yield;
      const level = Math.round((LEVELS * (order + 1)) / shoreWidths.length);
      context.strokeStyle = `rgb(0 ${level} 0)`;
      context.lineWidth = width / shrink;
      context.stroke(outline);
      drawNow(context);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.format = RGFormat;
  texture.anisotropy = software ? 1 : ANISOTROPY;
  if (window === WHOLE_WORLD) texture.wrapS = RepeatWrapping;
  return texture;
}

type Band = readonly [latN: number, color: string];
type Patch = readonly [
  lonE: number,
  latN: number,
  acrossDeg: number,
  tallDeg: number,
  color: string,
];

const BANDS: readonly Band[] = [
  [90, '#dfe7ec'],
  [74, '#a9b0ac'],
  [66, '#56604f'],
  [57, '#46563a'],
  [47, '#66734a'],
  [36, '#87835a'],
  [24, '#94875a'],
  [10, '#5b7038'],
  [0, '#365c2a'],
  [-12, '#5b7038'],
  [-24, '#8a8050'],
  [-38, '#6d7646'],
  [-55, '#5f6a50'],
  [-66, '#eef3f6'],
  [-90, '#f4f8fa'],
];

const PATCHES: readonly Patch[] = [
  [100, 62, 60, 9, '#46523b'],
  [-100, 57, 40, 9, '#46543d'],
  [10, 50, 16, 7, '#5f7343'],
  [15, 63, 10, 7, '#46563b'],
  [-80, 39, 11, 9, '#50673a'],
  [-103, 42, 10, 10, '#8b865a'],
  [-111, 34, 9, 8, '#b0946a'],
  [-104, 26, 7, 6, '#a48c60'],
  [-70, -23, 6, 12, '#a58d69'],
  [-69, -45, 6, 9, '#8f8363'],
  [-61, -34, 7, 6, '#75803f'],
  [-45, -10, 9, 9, '#7b7d43'],
  [-61, -4, 17, 10, '#2c5525'],
  [-5, 22, 18, 9, '#cfb081'],
  [20, 24, 18, 8, '#d0ae7c'],
  [10, 13, 26, 3, '#8f8449'],
  [21, 0, 12, 7, '#2f5827'],
  [40, 4, 8, 9, '#8d7f50'],
  [21, -24, 9, 7, '#ae8d5e'],
  [46, 23, 12, 9, '#caa572'],
  [58, 33, 11, 6, '#ae9669'],
  [71, 27, 6, 5, '#b89a68'],
  [79, 19, 8, 8, '#7f7c49'],
  [66, 45, 16, 5, '#9a9063'],
  [86, 40, 14, 5, '#bba47a'],
  [88, 33, 12, 4, '#a99e88'],
  [105, 43, 11, 5, '#b39d72'],
  [104, 14, 9, 11, '#3d6531'],
  [115, 0, 24, 8, '#31592a'],
  [133, -25, 17, 9, '#b5794a'],
  [-4, 40, 6, 4, '#908459'],
  [-75, 74, 24, 8, '#c5ced2'],
  [-41, 73, 17, 9, '#f3f8fb'],
  [-46, 65, 7, 6, '#eef4f8'],
  [-18, 65, 5, 1.5, '#7d8478'],
];

export function biomeMap(): CanvasTexture {
  const { width, height } = BIOME_SIZE;
  const canvas = canvasOf(width, height);
  const context = canvas.getContext('2d');
  if (context) {
    const degree = height / (WHOLE_WORLD.north - WHOLE_WORLD.south);
    const gradient = context.createLinearGradient(0, 0, 0, height);
    BANDS.forEach(([latN, color]) => gradient.addColorStop((90 - latN) / 180, color));
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    PATCHES.forEach(([lonE, latN, acrossDeg, tallDeg, color]) => {
      const reach = tallDeg * degree * 1.3;
      const soft = context.createRadialGradient(0, 0, reach * 0.35, 0, 0, reach);
      soft.addColorStop(0, color);
      soft.addColorStop(1, `${color}00`);
      const stretch = Math.max(1, acrossDeg / tallDeg / Math.cos(toRadians(latN)) ** 0.5);
      context.setTransform(stretch, 0, 0, 1, (lonE + 180) * degree, (90 - latN) * degree);
      context.fillStyle = soft;
      context.fillRect(-reach, -reach, 2 * reach, 2 * reach);
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  return texture;
}
