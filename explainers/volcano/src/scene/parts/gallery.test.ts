import { WebGLRenderTarget } from 'three';
import type { Texture, WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ResourceTracker } from '@core/scene/resources';
import { PICTURE_IDS } from '../geometry/pictures';
import type { Pictures } from '../geometry/pictures';
import { Gallery } from './gallery';

const PRINTED = ['uLayers', 'uBlocks', 'uCrust'] as const;
const SHOWN = ['uDaySky', 'uDuskSky', 'uMelt'] as const;

function setUp(stillness = false) {
  const targets: unknown[] = [];
  const renderer = {
    getRenderTarget: () => null,
    setRenderTarget: vi.fn((target: unknown) => targets.push(target)),
    render: vi.fn(),
  } as unknown as WebGLRenderer;
  const close = vi.fn();
  const pictures = Object.fromEntries(
    PICTURE_IDS.map((id) => [id, { width: 4, height: 4, close }]),
  ) as unknown as Pictures;
  const tracker = new ResourceTracker();
  return {
    renderer,
    targets,
    close,
    pictures,
    tracker,
    gallery: new Gallery(tracker, stillness, false),
  };
}

describe('the gallery', () => {
  it('shows one grey stand-in until the pictures are there', () => {
    const { gallery } = setUp();
    const { uHung, ...rest } = gallery.uniforms;
    expect(uHung.value).toBe(0);
    expect(new Set(Object.values(rest).map(({ value }) => value)).size).toBe(1);
  });

  it('prints each rock with its relief once and then fades the pictures in', () => {
    const { gallery, pictures, renderer, targets } = setUp();
    gallery.hang(pictures, renderer);
    const printed = targets.filter((target) => target instanceof WebGLRenderTarget);
    expect(printed.map(({ texture }) => texture)).toEqual(
      PRINTED.map((name) => gallery.uniforms[name].value),
    );
    expect(targets.at(-1)).toBeNull();
    SHOWN.forEach((name) =>
      expect(Object.values(pictures)).toContain((gallery.uniforms[name].value as Texture).image),
    );
    expect(gallery.uniforms.uHung.value).toBe(0);
    expect(gallery.update(0.4)).toBe(true);
    expect(gallery.uniforms.uHung.value).toBeGreaterThan(0);
    gallery.update(1);
    expect(gallery.uniforms.uHung.value).toBe(1);
    expect(gallery.update(1)).toBe(false);
  });

  it('prints again when the browser took the graphics away', () => {
    const { gallery, pictures, renderer } = setUp(true);
    gallery.print(renderer);
    expect(renderer.render).not.toHaveBeenCalled();
    gallery.hang(pictures, renderer);
    expect(gallery.uniforms.uHung.value).toBe(1);
    gallery.print(renderer);
    expect(renderer.render).toHaveBeenCalledTimes(2 * PRINTED.length);
  });

  it('closes every picture at the end', () => {
    const { gallery, pictures, renderer, tracker, close } = setUp();
    gallery.hang(pictures, renderer);
    tracker.dispose();
    expect(close).toHaveBeenCalledTimes(PICTURE_IDS.length);
  });
});
