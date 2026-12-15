import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { yieldToMain } from '@core/scene/pacing';
import { paintSteps } from './paint';
import type { PaintJob, Painted } from './paint';

type Deliver = (painted: Painted) => void;

const ANISOTROPY = 8;

export function openPainter(): Worker | null {
  try {
    return new Worker(new URL('./pixels.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
}

async function paintHere(jobs: readonly PaintJob[], deliver: Deliver, live: () => boolean) {
  for (const job of jobs) {
    const steps = paintSteps(job);
    let step = steps.next();
    while (!step.done) {
      await yieldToMain();
      if (!live()) return;
      step = steps.next();
    }
    deliver({ id: job.id, pixels: step.value });
  }
}

export function paintAway(
  jobs: readonly PaintJob[],
  deliver: Deliver,
  open: () => Worker | null = openPainter,
): () => void {
  let live = true;
  const pending = new Set(jobs.map((job) => job.id));
  const worker = open();
  const fallBack = () => {
    worker?.terminate();
    void paintHere(
      jobs.filter((job) => pending.has(job.id)),
      deliver,
      () => live,
    );
  };
  if (worker) {
    worker.onerror = fallBack;
    worker.onmessage = (event: MessageEvent<Painted>) => {
      pending.delete(event.data.id);
      if (live) deliver(event.data);
      if (pending.size === 0) worker.terminate();
    };
    worker.postMessage(jobs);
  } else fallBack();
  return () => {
    live = false;
    worker?.terminate();
  };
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
