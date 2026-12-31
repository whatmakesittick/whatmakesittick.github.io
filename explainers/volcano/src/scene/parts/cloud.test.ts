import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCloud } from './cloud';
import type { CloudLook, CloudShape } from './cloudShape';
import { createCamera, createEffectContext, createFakeRenderer, show } from './testing';

const context = createEffectContext();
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
  cap: null,
};
const LOOK: CloudLook = {
  amount: 1,
  density: 14,
  thinStart: 0.02,
  pace: 0.05,
  tone: '#ffffff',
  ashTone: '#6c5640',
  dustTone: '#b3a088',
  ash: { amount: 0, fromM: 0, reachM: 1, wideM: 1 },
  dust: { amount: 0, fromM: 0, reachM: 1, highM: 1, wideM: 1 },
};

afterAll(() => context.tracker.dispose());

describe('cloud', () => {
  const cloud = buildCloud(context, 'cloud', () => 0);
  const camera = createCamera();

  beforeEach(() => {
    cloud.setShape(SHAPE);
    cloud.setLook(LOOK);
    context.air.setTime(10);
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
    cloud.setLook({ ...LOOK, density: 5 });
    show(cloud.mesh, camera, renderer);
    expect(render).toHaveBeenCalledOnce();
  });

  it('draws again when time goes on', () => {
    context.air.setTime(11);
    show(cloud.mesh, camera, renderer);
    expect(render).toHaveBeenCalledOnce();
  });

  it('is hidden when there is none', () => {
    cloud.setLook({ ...LOOK, amount: 0 });
    expect(cloud.mesh.visible).toBe(false);
  });
});
