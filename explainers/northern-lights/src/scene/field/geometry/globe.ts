import { DataTexture, LinearFilter, RGFormat, RepeatWrapping } from 'three';
import { GLOBE } from './globe.data';

export const GLOBE_SIZE = { width: 144, height: 72 } as const;

const FULL = 255;
const BITS = 8;

function bytesOf(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
}

export function readGlobe(): Uint8Array {
  const pixels = new Uint8Array(GLOBE_SIZE.width * GLOBE_SIZE.height * 2);
  const land = bytesOf(GLOBE.land);
  for (let cell = 0; cell < pixels.length / 2; cell += 1) {
    pixels[cell * 2] = (land[Math.floor(cell / BITS)] >> (cell % BITS)) & 1 ? FULL : 0;
  }
  const cities = bytesOf(GLOBE.cities);
  let cell = 0;
  for (let at = 0; at < cities.length; at += 2) {
    cell += cities[at];
    if (cities[at + 1] > 0) pixels[cell * 2 + 1] = cities[at + 1];
  }
  return pixels;
}

export function globeTexture(): DataTexture {
  const { width, height } = GLOBE_SIZE;
  const texture = new DataTexture(readGlobe(), width, height, RGFormat);
  texture.wrapS = RepeatWrapping;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
