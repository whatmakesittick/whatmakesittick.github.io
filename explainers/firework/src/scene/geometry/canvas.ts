import { lerp } from '@core/math';
import { seededRandom } from '@core/random';
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

const ANISOTROPY = 8;

type Range = readonly [from: number, to: number];

export function paintedTexture(
  width: number,
  height: number,
  paint: (context: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context) paint(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = ANISOTROPY;
  texture.wrapS = RepeatWrapping;
  return texture;
}

export function speckle(
  context: CanvasRenderingContext2D,
  count: number,
  [width, height]: readonly [number, number],
  [darkest, lightest]: Range,
): void {
  const random = seededRandom(count);
  for (let index = 0; index < count; index += 1) {
    const tone = lerp(darkest, lightest, random());
    context.fillStyle = `rgb(${tone},${tone},${tone})`;
    context.fillRect(random() * width, random() * height, 1.8, 1.8);
  }
}
