import { describe, expect, it } from 'vitest';
import { Eased } from './easing';

const FRAME = 1 / 60;

describe('Eased', () => {
  it('goes to its goal without jumping and then rests there', () => {
    const eased = new Eased({ storm: { topM: 0 }, foot: [0, 100] }, 0.3);
    const goal = { storm: { topM: 1000 }, foot: [50, 0] };
    eased.aim(goal);
    let before = eased.now;
    let frames = 0;
    while (eased.update(FRAME)) {
      expect(eased.now.storm.topM - before.storm.topM).toBeLessThan(60);
      expect(eased.now.foot[1]).toBeLessThanOrEqual(before.foot[1]);
      before = eased.now;
      frames += 1;
    }
    expect(eased.now).toBe(goal);
    expect(frames * FRAME).toBeLessThan(4);
    expect(eased.update(FRAME)).toBe(false);
  });

  it('is there at once when nothing may move', () => {
    const eased = new Eased({ glass: 0 }, 0);
    eased.aim({ glass: 1 });
    eased.update(FRAME);
    expect(eased.now.glass).toBe(1);
  });
});
