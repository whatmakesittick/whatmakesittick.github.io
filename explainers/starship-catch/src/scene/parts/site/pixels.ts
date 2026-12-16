import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { runPaced } from '@core/scene/pacing';
import type { Steps } from '@core/scene/pacing';
import type { PaintJob, Painted } from './paint';

type Deliver = (painted: Painted) => void;
type Live = () => boolean;

const ANISOTROPY = 8;

export function openPainter(): Worker | null {
  try {
    return new Worker(new URL('./pixels.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
}

function* whileLive<T>(steps: Steps<T>, live: Live): Steps<T | null> {
  let step = steps.next();
  while (!step.done) {
    if (!live()) return null;
    yield;
    step = steps.next();
  }
  return step.value;
}

async function paintHere(jobs: readonly PaintJob[], deliver: Deliver, live: Live) {
  const { paintSteps } = await import('./paint');
  for (const job of jobs) {
    const pixels = await runPaced(whileLive(paintSteps(job), live));
    if (!pixels || !live()) return;
    deliver({ id: job.id, size: job.size, pixels });
  }
}

export function paintAway(
  jobs: readonly PaintJob[],
  deliver: Deliver,
  open: () => Worker | null = openPainter,
): () => void {
  let live = true;
  const pending = [...jobs];
  const worker = open();
  const fallBack = () => {
    worker?.terminate();
    void paintHere(pending.splice(0), deliver, () => live);
  };
  if (worker) {
    worker.onerror = fallBack;
    worker.onmessage = ({ data }: MessageEvent<Painted>) => {
      pending.splice(
        pending.findIndex((job) => job.id === data.id && job.size === data.size),
        1,
      );
      if (live) deliver(data);
      if (pending.length === 0) worker.terminate();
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
