import type { ShaderMaterial } from 'three';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCloud } from './cloud';
import type { CloudLook, CloudShape } from './cloudShape';
import { createCamera, createPartContext, createFakeRenderer, show } from './testing';

const context = createPartContext();
const render = vi.fn();
const renderer = createFakeRenderer(render);

const SHAPE: CloudShape = {
  from: [0, 300, 0],
  foot: [0, 0],
  span: [0, 0],
  startM: 60,
  topM: 3000,
  growth: 0.24,
  bend: 0.5,
  seed: 0,
  cap: null,
};
const LOOK: CloudLook = {
  amount: 1,
  density: 14,
  thinStart: 0.02,
  thinEnd: 1,
  fade: 0,
  yields: false,
  key: [0, 1, 0],
  pace: 0.05,
  grain: 0.36,
  curl: 1.9,
  wisp: 2.6,
  tone: '#ffffff',
  footTone: '#d8cfc4',
  ashTone: '#6c5640',
  dustTone: '#b3a088',
  ash: { amount: 0, fromM: 0, reachM: 1, wideM: 1 },
  dust: { amount: 0, fromM: 0, reachM: 1, highM: 1, wideM: 1 },
};

afterAll(() => context.tracker.dispose());

describe('cloud', () => {
  const cloud = buildCloud(context);
  const camera = createCamera();
  const { uTime } = context.air.uniforms;

  beforeEach(async () => {
    cloud.show(SHAPE, LOOK);
    uTime.value = 10;
    show(cloud.mesh, camera, renderer);
    await Promise.resolve();
    show(cloud.mesh, camera, renderer);
    show(cloud.mesh, camera, renderer);
    render.mockClear();
  });

  it('keeps its picture while nothing changes', () => {
    show(cloud.mesh, camera, renderer);
    expect(render).not.toHaveBeenCalled();
  });

  it('draws again when the camera moves', () => {
    camera.position.x += 1;
    show(cloud.mesh, camera, renderer);
    expect(render).toHaveBeenCalledOnce();
  });

  it('draws again when the look changes while time stands still', () => {
    cloud.show(SHAPE, { ...LOOK, density: 5 });
    show(cloud.mesh, camera, renderer);
    expect(render).toHaveBeenCalledOnce();
  });

  it('draws again when time goes on', () => {
    uTime.value = 11;
    show(cloud.mesh, camera, renderer);
    expect(render).toHaveBeenCalledOnce();
  });

  it('waits for its shader before the first picture', async () => {
    const cold = buildCloud(context);
    cold.show(SHAPE, LOOK);
    show(cold.mesh, camera, renderer);
    expect(render).not.toHaveBeenCalled();
    expect(cold.isUnfinished()).toBe(true);
    await Promise.resolve();
    show(cold.mesh, camera, renderer);
    expect(render).toHaveBeenCalledOnce();
    expect(cold.isUnfinished()).toBe(false);
  });

  it('steps down from the full picture, never below the simplest', () => {
    const rich = buildCloud({ ...context, quality: 'full' });
    expect([rich.simplify(), rich.simplify(), rich.simplify()]).toEqual([true, true, false]);
  });

  it('comes back up to the full picture, never above it', () => {
    const rich = buildCloud({ ...context, quality: 'full' });
    rich.simplify();
    expect([rich.enrich(), rich.enrich()]).toEqual([true, false]);
  });

  it('draws again after the graphics context was lost', () => {
    renderer.properties = {} as typeof renderer.properties;
    show(cloud.mesh, camera, renderer);
    expect(render).toHaveBeenCalledOnce();
  });

  it('keeps the old picture out of sight until the ash column has its shader', async () => {
    const cap = { atM: 2500, thickM: 400, spreadM: 1500, settled: 1 };
    cloud.show({ ...SHAPE, cap }, LOOK);
    const { uAmount } = (cloud.mesh.material as ShaderMaterial).uniforms;
    show(cloud.mesh, camera, renderer);
    expect(render).not.toHaveBeenCalled();
    expect(uAmount.value).toBe(0);
    await Promise.resolve();
    show(cloud.mesh, camera, renderer);
    expect(render).toHaveBeenCalledOnce();
    expect(uAmount.value).toBe(1);
  });

  it('is hidden when there is none', () => {
    cloud.show(SHAPE, { ...LOOK, amount: 0 });
    expect(cloud.mesh.visible).toBe(false);
  });
});
