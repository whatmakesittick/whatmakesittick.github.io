import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import type { PaintJob, Painted } from './paint';

const ANISOTROPY = 8;

function openPainter(): Worker | null {
  try {
    return new Worker(new URL('./pixels.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
}

export function paintAway(
  jobs: readonly PaintJob[],
  deliver: (painted: Painted) => void,
): () => void {
  const worker = typeof Worker === 'undefined' ? null : openPainter();
  if (!worker) return () => {};
  let left = jobs.length;
  worker.onerror = () => worker.terminate();
  worker.onmessage = (event: MessageEvent<Painted>) => {
    deliver(event.data);
    left -= 1;
    if (left === 0) worker.terminate();
  };
  worker.postMessage(jobs);
  return () => worker.terminate();
}

export function pixelTexture(size: number, pixels: Uint8Array, colour: boolean): DataTexture {
  const texture = new DataTexture(pixels, size, size);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = ANISOTROPY;
  if (colour) texture.colorSpace = SRGBColorSpace;
  else texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}
