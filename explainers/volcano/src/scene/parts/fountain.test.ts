import { afterAll, describe, expect, it } from 'vitest';
import type { Points } from 'three';
import { METRE, TALLEST_M } from '../constants';
import { buildFountain } from './fountain';
import { createCamera, createEffectContext, createFakeRenderer, show } from './testing';

const context = createEffectContext();
const renderer = createFakeRenderer();
const groundAt = () => 0;

afterAll(() => context.tracker.dispose());

describe('fountain', () => {
  const fountain = buildFountain(context, 'fountain', { at: [0, 0, 0], seed: 3, groundAt });
  const [clots] = fountain.root.children as Points[];

  function drawnFrom(metres: number): number {
    const camera = createCamera();
    camera.position.set(0, 0, metres * METRE);
    show(clots, camera, renderer);
    return clots.geometry.drawRange.count;
  }

  it('is gone when the vent rests', () => {
    fountain.set({ heightM: 0 });
    expect(fountain.root.visible).toBe(false);
    fountain.set({ heightM: TALLEST_M });
    expect(fountain.root.visible).toBe(true);
  });

  it('draws fewer clots from far away', () => {
    fountain.set({ heightM: TALLEST_M });
    const near = drawnFrom(500);
    expect(near).toBe(clots.geometry.getAttribute('position').count);
    expect(drawnFrom(9000)).toBeLessThan(near / 3);
  });
});
