import { afterAll, describe, expect, it } from 'vitest';
import type { Mesh } from 'three';
import { METRE } from '../constants';
import { buildLava } from './lava';
import { createEffectContext } from './testing';

const context = createEffectContext();
const slopeAt = (east: number, south: number) => 0.2 * east - 0.1 * south;

afterAll(() => context.tracker.dispose());

describe('lava', () => {
  it('lies just above the ground everywhere', () => {
    const lava = buildLava(
      context,
      'flows',
      [
        { kind: 'pool', at: [0, 0], radiusM: 100, fadeM: 300 },
        {
          kind: 'river',
          fadeM: 700,
          stops: [
            { at: [0, 0], wideM: 40 },
            { at: [200, 90], wideM: 60 },
            { at: [420, 60], wideM: 120 },
          ],
        },
      ],
      slopeAt,
    );
    lava.root.children.forEach((child) => {
      const places = (child as Mesh).geometry.getAttribute('position');
      for (let at = 0; at < places.count; at += 1) {
        const ground = slopeAt(places.getX(at) / METRE, places.getZ(at) / METRE);
        const lift = places.getY(at) / METRE - ground;
        expect(lift).toBeGreaterThan(0);
        expect(lift).toBeLessThan(3);
      }
    });
  });
});
