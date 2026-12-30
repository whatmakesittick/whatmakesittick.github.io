import {
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from 'three';
import { readCities } from '@core/earth/earthData';
import type { LonLat } from '@core/earth/earthData';
import { WHOLE_WORLD, biomeMap } from '@core/earth/landMasks';
import type { MapWindow } from '@core/earth/landMasks';
import { FULL_TURN, toRadians } from '@core/math';
import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import { ANISOTROPY } from '../constants';

type Rings = readonly (readonly LonLat[])[];

const PICTURE = { width: 1536, height: 768 } as const;
const CITY_MAP = { width: 2048, height: 1024, small: 0.8, large: 2.6, batch: 120 } as const;
const SUBURBS = { seed: 512, fewest: 5, most: 26, reach: 15 } as const;
const LAMP = 8;
const SEA = '#0a0a33';

export function pictureOf(
  image: ImageBitmap | HTMLCanvasElement,
  software: boolean,
  isColor = true,
): Texture {
  const texture = new Texture(image);
  texture.colorSpace = isColor ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = software ? 1 : ANISOTROPY;
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

export function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, context: canvas.getContext('2d', { willReadFrequently: true }) };
}

export function* paintedEarth(
  rings: Rings,
  { west, east, south, north }: MapWindow,
  biomes: HTMLCanvasElement,
): Steps<HTMLCanvasElement> {
  const { width, height } = PICTURE;
  const { canvas, context } = canvasOf(width, height);
  if (!context) return canvas;
  const across = width / (east - west);
  const down = height / (north - south);
  context.fillStyle = SEA;
  context.fillRect(0, 0, width, height);
  const outline = new Path2D();
  rings.forEach((ring) => {
    ring.forEach(([lonE, latN], order) => {
      const place = [(lonE - west) * across, (north - latN) * down] as const;
      if (order === 0) outline.moveTo(...place);
      else outline.lineTo(...place);
    });
    outline.closePath();
  });
  yield;
  context.clip(outline, 'evenodd');
  const whole = WHOLE_WORLD;
  context.drawImage(
    biomes,
    (whole.west - west) * across,
    (north - whole.north) * down,
    (whole.east - whole.west) * across,
    (whole.north - whole.south) * down,
  );
  context.getImageData(0, 0, 1, 1);
  yield;
  return canvas;
}

export interface EarthMaps {
  readonly whole: Texture;
  readonly track: Texture;
}

export function* paintedMaps(rings: Rings, box: MapWindow, software: boolean): Steps<EarthMaps> {
  const biomes = biomeMap();
  const image = biomes.image as HTMLCanvasElement;
  const whole = pictureOf(yield* paintedEarth(rings, WHOLE_WORLD, image), software);
  const track = pictureOf(yield* paintedEarth(rings, box, image), software);
  return { whole, track };
}

function lampPicture(): HTMLCanvasElement {
  const { canvas, context } = canvasOf(2 * LAMP, 2 * LAMP);
  if (!context) return canvas;
  const glow = context.createRadialGradient(LAMP, LAMP, 0, LAMP, LAMP, LAMP);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, 2 * LAMP, 2 * LAMP);
  return canvas;
}

export function* cityMap(data: string, software: boolean): Steps<Texture> {
  const { width, height, small, large, batch } = CITY_MAP;
  const { canvas, context } = canvasOf(width, height);
  if (context) {
    context.fillStyle = 'black';
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'lighter';
    context.fillStyle = 'white';
    const lamp = lampPicture();
    const random = seededRandom(SUBURBS.seed);
    for (const [index, { at, size }] of readCities(data).entries()) {
      const [x, y] = [((at[0] + 180) / 360) * width, ((90 - at[1]) / 180) * height];
      const radius = small + size * large;
      context.globalAlpha = 0.35 + 0.65 * size;
      context.drawImage(lamp, x - radius, y - radius, 2 * radius, 2 * radius);
      const suburbs = SUBURBS.fewest + size * SUBURBS.most;
      for (let suburb = 0; suburb < suburbs; suburb += 1) {
        const [turn, away] = [random() * FULL_TURN, SUBURBS.reach * random() ** 1.6];
        const wide = away / Math.cos(toRadians(at[1]));
        context.globalAlpha = 0.12 + 0.4 * random() * size;
        context.fillRect(x + Math.cos(turn) * wide, y + Math.sin(turn) * away, 1, 1);
      }
      if (index % batch === 0) yield;
    }
  }
  return pictureOf(canvas, software, false);
}
