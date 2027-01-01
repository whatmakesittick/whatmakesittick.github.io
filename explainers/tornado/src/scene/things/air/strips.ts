import {
  CustomBlending,
  Float32BufferAttribute,
  InstancedBufferGeometry,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Vector2,
} from 'three';
import type { WebGLRenderer } from 'three';

export const GLOWING = {
  transparent: true,
  depthWrite: false,
  toneMapped: false,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
} as const;

export function strip(pieces: number): InstancedBufferGeometry {
  const places = Array.from({ length: pieces + 1 }, (_, n) => [
    [n / pieces, -1, 0],
    [n / pieces, 1, 0],
  ]).flat(2);
  const faces = Array.from({ length: pieces }, (_, n) =>
    [0, 1, 2, 2, 1, 3].map((corner) => corner + n * 2),
  );
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  geometry.setIndex(faces.flat());
  return geometry;
}

export function fitPixel(pixel: Vector2, renderer: WebGLRenderer): void {
  const target = renderer.getRenderTarget();
  if (target) pixel.set(target.width, target.height);
  else renderer.getDrawingBufferSize(pixel);
  pixel.set(2 / pixel.x, 2 / pixel.y);
}
