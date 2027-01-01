import { afterAll, describe, expect, it } from 'vitest';
import type { Points } from 'three';
import { METRE, TALLEST_M } from '../constants';
import { buildFountain } from './fountain';
import { createCamera, createPartContext, createFakeRenderer, show } from './testing';

const context = createPartContext();
const REST = { fountainM: 0, domeM: 0, flame: 0 };
const renderer = createFakeRenderer();

afterAll(() => context.tracker.dispose());

describe('fountain', () => {
  const fountain = buildFountain(context, 'southFountain', { at: [0, 0, 0], seed: 3, spout: 0 });
  const [jet, dome] = fountain.root.children;
  const [clots] = jet.children as Points[];

  function drawnFrom(metres: number): number {
    const camera = createCamera();
    camera.position.set(0, 0, metres * METRE);
    show(clots, camera, renderer);
    return clots.geometry.drawRange.count;
  }

  it('is gone when the vent rests', () => {
    fountain.set(REST);
    expect(jet.visible).toBe(false);
    expect(dome.visible).toBe(false);
    fountain.set({ ...REST, fountainM: TALLEST_M });
    expect(jet.visible).toBe(true);
  });

  it('wells up as a dome before it rises', () => {
    fountain.set({ ...REST, domeM: 6 });
    expect(jet.visible).toBe(false);
    expect(dome.visible).toBe(true);
  });

  it('leaves the dome to the vents that have a crater', () => {
    const side = buildFountain(context, 'northFountain', { at: [0, 0, 0], seed: 5 });
    side.set({ ...REST, fountainM: 30 });
    expect(side.root.children.map(({ visible }) => visible)).toEqual([true, false, false]);
  });

  it('glows from afar only beside an ash column', () => {
    const ember = jet.children.at(-1)!;
    fountain.set({ ...REST, fountainM: TALLEST_M });
    expect(ember.visible).toBe(false);
    fountain.set({ ...REST, fountainM: TALLEST_M }, true);
    expect(ember.visible).toBe(true);
  });

  it('draws fewer clots from far away', () => {
    fountain.set({ ...REST, fountainM: TALLEST_M });
    const near = drawnFrom(500);
    expect(near).toBe(clots.geometry.getAttribute('position').count);
    expect(drawnFrom(9000)).toBeLessThan(near / 3);
  });
});
