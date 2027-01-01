import { describe, expect, it } from 'vitest';
import { EASE_S } from './constants';
import { eased, sameShown } from './easing';
import type { Shown } from './easing';

const FRAME_S = 1 / 60;
const near: Shown = { standKm: 82, eye: 0, lines: 0 };
const far: Shown = { standKm: 800, eye: 1, lines: 1 };

function walk(frames: number): Shown[] {
  const all = [near];
  for (let frame = 0; frame < frames; frame += 1) {
    all.push(eased(all[all.length - 1], far, FRAME_S));
  }
  return all;
}

describe('the easing', () => {
  it('arrives, and then stands still', () => {
    const longest = Math.max(...Object.values(EASE_S));
    const last = walk(Math.ceil((2 * longest) / FRAME_S)).at(-1) ?? near;
    expect(last).toEqual(far);
    expect(sameShown(last, eased(last, far, FRAME_S))).toBe(true);
  });

  it('never turns back and never passes its goal', () => {
    walk(60).reduce((before, now) => {
      expect(now.standKm).toBeGreaterThanOrEqual(before.standKm);
      expect(now.standKm).toBeLessThanOrEqual(far.standKm);
      expect(now.eye).toBeGreaterThanOrEqual(before.eye);
      expect(now.eye).toBeLessThanOrEqual(far.eye);
      return now;
    });
  });
});
