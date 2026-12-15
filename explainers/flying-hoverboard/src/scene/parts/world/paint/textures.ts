import {
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { runPaced } from '@core/scene/pacing';
import type { Steps } from '@core/scene/pacing';
import type { ResourceTracker } from '@core/scene/resources';
import type { PixelResponse } from './pixels.worker';
import type { paintRows as PaintRowsFunction } from './recipes';
import { LAYOUTS, TEXTURE_IDS, pixelCount } from './layouts';
import type { Layout, TextureId } from './layouts';

export type WorldTextures = Readonly<Record<TextureId, DataTexture>>;

const ANISOTROPY = 8;

type PaintRows = typeof PaintRowsFunction;

function blankTexture(recipe: Layout): DataTexture {
  const { width, height, blank } = recipe;
  const pixels = new Uint8Array(width * height * blank.length);
  for (let offset = 0; offset < pixels.length; offset += blank.length) pixels.set(blank, offset);
  const texture = new DataTexture(pixels, width, height, RGBAFormat);
  const wrap = recipe.clamp ? ClampToEdgeWrapping : RepeatWrapping;
  texture.wrapS = wrap;
  texture.wrapT = wrap;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = ANISOTROPY;
  texture.colorSpace = recipe.linear ? NoColorSpace : SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createWorldTextures(tracker: ResourceTracker): WorldTextures {
  const entries = TEXTURE_IDS.map((id) => [id, tracker.track(blankTexture(LAYOUTS[id]))]);
  return Object.fromEntries(entries) as WorldTextures;
}

function openPixelWorker(): Worker | null {
  try {
    return new Worker(new URL('./pixels.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
}

export function paintWorldTextures(textures: WorldTextures, invalidate: () => void): () => void {
  const painted = new Set<TextureId>();
  let stopped = false;
  const deliver = (id: TextureId, pixels: Uint8Array) => {
    if (stopped) return;
    (textures[id].image.data as Uint8Array).set(pixels);
    textures[id].needsUpdate = true;
    painted.add(id);
    invalidate();
  };
  function* paintMissing(paintRows: PaintRows): Steps<void> {
    for (const id of TEXTURE_IDS) {
      if (painted.has(id)) continue;
      const pixels = new Uint8Array(pixelCount(id));
      if (!(yield* paintRows(id, pixels, () => stopped))) return;
      deliver(id, pixels);
    }
  }
  const fallback = () =>
    void import('./recipes').then(({ paintRows }) => runPaced(paintMissing(paintRows)));
  const worker = openPixelWorker();
  if (worker) {
    worker.onmessage = (event: MessageEvent<PixelResponse>) => {
      deliver(event.data.id, event.data.pixels);
      if (painted.size === TEXTURE_IDS.length) worker.terminate();
    };
    worker.onerror = () => {
      worker.terminate();
      fallback();
    };
    worker.postMessage(TEXTURE_IDS);
  } else {
    fallback();
  }
  return () => {
    stopped = true;
    worker?.terminate();
  };
}
