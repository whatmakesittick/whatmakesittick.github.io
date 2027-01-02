import { PerspectiveCamera } from 'three';
import type { WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildGround, looksDown } from './ground';

function looking(at: readonly [number, number, number]): PerspectiveCamera {
  const camera = new PerspectiveCamera(60, 1.5);
  camera.lookAt(...at);
  camera.updateMatrixWorld();
  return camera;
}

describe('looksDown', () => {
  it('sees the grass when the lower edge of the picture meets the ground', () => {
    expect(looksDown(looking([10, 0, 0]))).toBe(true);
    expect(looksDown(looking([10, 4, 0]))).toBe(true);
  });

  it('sees no grass when it looks up the inside of the tornado', () => {
    expect(looksDown(looking([1, 10, 0]))).toBe(false);
  });
});

describe('painting the ground', () => {
  const image = () => ({ width: 1, height: 1, close: vi.fn() }) as unknown as ImageBitmap;

  it('lets go of pictures that arrive after the scene was taken down', async () => {
    const ground = buildGround('software', {}, () => 0, false);
    const colours = { near: image(), around: image(), outside: image() };
    const pictures = { turf: image() };
    const initTexture = vi.fn();
    ground.dispose();
    await ground.paint(
      { colours, pictures } as unknown as Parameters<typeof ground.paint>[0],
      { initTexture } as unknown as WebGLRenderer,
    );
    [...Object.values(colours), pictures.turf].forEach(({ close }) =>
      expect(close).toHaveBeenCalledOnce(),
    );
    expect(initTexture).not.toHaveBeenCalled();
    expect(ground.update(1)).toBe(false);
  });
});
