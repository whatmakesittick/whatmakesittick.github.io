import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { ROLL_EASE } from '../../constants';
import { HeldEase } from './displayEase';

const FRAME_S = 1 / 60;
const FULL_ROLL_RAD = toRadians(110);
const BRIEF_SPIKE_S = 0.3;

function run(ease: HeldEase, target: (seconds: number) => number, toS: number): number[] {
  const values: number[] = [];
  for (let seconds = 0; seconds < toS; seconds += FRAME_S) {
    values.push(ease.step(target(seconds), FRAME_S));
  }
  return values;
}

describe('held ease', () => {
  it('turns a brief roll into a roll of about a second that holds and comes back', () => {
    const ease = new HeldEase(ROLL_EASE, 0);
    const values = run(ease, (s) => (s < BRIEF_SPIKE_S ? FULL_ROLL_RAD : 0), 4);
    const nearlyFull = values.findIndex((value) => value > FULL_ROLL_RAD * 0.95) * FRAME_S;
    expect(nearlyFull).toBeGreaterThan(1);
    expect(nearlyFull).toBeLessThan(1.6);
    const held = values.filter((value) => value > FULL_ROLL_RAD * 0.95).length * FRAME_S;
    expect(held).toBeGreaterThan(0.2);
    expect(values[values.length - 1]).toBeLessThan(FULL_ROLL_RAD * 0.02);
  });

  it('snaps to the paused value at once', () => {
    const ease = new HeldEase(ROLL_EASE, 0);
    ease.step(FULL_ROLL_RAD, FRAME_S);
    ease.snap(-0.5);
    expect(ease.value).toBe(-0.5);
  });
});
