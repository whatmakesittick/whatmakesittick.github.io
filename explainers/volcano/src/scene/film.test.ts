import { describe, expect, it, vi } from 'vitest';
import { Color } from 'three';
import type { Mesh, ShaderMaterial, WebGLRenderTarget, WebGLRenderer } from 'three';
import type { Viewport } from '@core/scene/viewport';
import { VolcanoFilm } from './film';
import { undeveloped } from './shaders/filmShader';

const STAGE = { x: 1000, y: 600 };

function setUp(software = false) {
  const prints: (WebGLRenderTarget | null)[] = [];
  const renderer = {
    autoClear: true,
    getDrawingBufferSize: (into: { set(x: number, y: number): unknown }) =>
      into.set(STAGE.x, STAGE.y),
    setRenderTarget: (target: WebGLRenderTarget | null) => prints.push(target),
    render: vi.fn(),
    compileAsync: vi.fn(async () => {}),
  } as unknown as WebGLRenderer;
  const removeResize = vi.fn();
  const load = vi.fn();
  const viewport = {
    renderer,
    quality: { software, antialias: !software, maxPixelRatio: 2 },
    onResize: (listener: () => void) => {
      listener();
      return removeResize;
    },
    load,
  } as unknown as Viewport;
  return { film: new VolcanoFilm(viewport), renderer, prints, load, removeResize };
}

describe('the film', () => {
  it('draws the whole stage, and a smaller one on a slow device', () => {
    const { film } = setUp();
    const width = () => film.target.width;
    expect([film.target.width, film.target.height, film.target.samples]).toEqual([1000, 600, 4]);
    expect([film.simplify(), width(), film.simplify(), width()]).toEqual([true, 750, true, 600]);
    expect([film.simplify(), width()]).toEqual([false, 600]);
    expect([film.enrich(), film.enrich(), width(), film.enrich()]).toEqual([
      true,
      true,
      1000,
      false,
    ]);
  });

  it('draws smaller from the start without a graphics card', () => {
    const { film } = setUp(true);
    expect([film.target.width, film.target.samples, film.simplify()]).toEqual([750, 0, false]);
  });

  it('spreads the light down and up again and ends on the screen', () => {
    const { film, prints, renderer } = setUp();
    prints.length = 0;
    film.develop(renderer);
    expect(prints.map((target) => target?.width ?? null)).toEqual([
      500,
      250,
      125,
      63,
      32,
      16,
      32,
      63,
      125,
      250,
      500,
      null,
    ]);
    expect(renderer.autoClear).toBe(true);
  });

  it('moves the hot air with the clock of the scene', () => {
    const { film, renderer } = setUp();
    film.breathe(12.5);
    film.develop(renderer);
    const sheet = vi.mocked(renderer.render).mock.calls.at(-1)![0].children[0] as Mesh;
    expect((sheet.material as ShaderMaterial).uniforms.uClock.value).toBe(12.5);
  });

  it('compiles its steps ahead and leaves the viewport at the end', async () => {
    const { film, renderer, load, removeResize } = setUp();
    await film.prepare();
    expect(renderer.compileAsync).toHaveBeenCalledTimes(3);
    film.dispose();
    expect(load.mock.calls).toEqual([[film], [null]]);
    expect(removeResize).toHaveBeenCalledOnce();
  });

  it('keeps drawn lines below the light of the lava', () => {
    expect(undeveloped('#ffffff').r).toBeLessThan(3);
    const [dark, light] = [undeveloped('#404040').r, undeveloped('#c0c0c0').r];
    expect(dark).toBeGreaterThan(new Color('#404040').r * 0.2);
    expect(light).toBeGreaterThan(dark * 4);
  });
});
