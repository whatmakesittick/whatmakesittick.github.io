import { describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import type { Vector2, WebGLRenderer, Color } from 'three';
import { LensPass } from './lensPass';

const SCREEN = { width: 412, height: 870 };

function fakeRenderer(): WebGLRenderer {
  return {
    compileAsync: async () => undefined,
    getDrawingBufferSize: (size: Vector2) => size.set(SCREEN.width, SCREEN.height),
    getRenderTarget: () => null,
    setRenderTarget: () => undefined,
    getClearColor: (color: Color) => color,
    getClearAlpha: () => 1,
    setClearColor: () => undefined,
    clear: () => undefined,
    render: () => undefined,
  } as unknown as WebGLRenderer;
}

async function targetSize(maxPixels: number): Promise<{ width: number; height: number }> {
  const pass = new LensPass(maxPixels);
  const renderer = fakeRenderer();
  await pass.prepare(renderer);
  pass.render(renderer, new PerspectiveCamera());
  const { width, height } = pass.target;
  pass.dispose();
  return { width, height };
}

describe('lens pass', () => {
  it('traces every pixel of a screen within the limit', async () => {
    expect(await targetSize(SCREEN.width * SCREEN.height)).toEqual(SCREEN);
  });

  it('shrinks the traced image to the limit and keeps its shape', async () => {
    const limit = 90_000;
    const { width, height } = await targetSize(limit);
    expect(width * height).toBeLessThanOrEqual(limit);
    expect(width * height).toBeGreaterThan(limit * 0.95);
    expect(width / height).toBeCloseTo(SCREEN.width / SCREEN.height, 1);
  });
});
