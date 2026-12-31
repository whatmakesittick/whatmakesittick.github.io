import { describe, expect, it, vi } from 'vitest';
import { Pace } from './pace';

const SLOW = 0.06;
const QUICK = 0.016;

function watch(pace: Pace, frames: number, deltaSeconds: number): void {
  for (let frame = 0; frame < frames; frame += 1) pace.watch(deltaSeconds);
}

describe('pace', () => {
  it('steps down when the frames stay slow', () => {
    const stepDown = vi.fn(() => true);
    watch(new Pace(stepDown), 60, SLOW);
    expect(stepDown).toHaveBeenCalledOnce();
  });

  it('forgives a few slow frames among quick ones', () => {
    const stepDown = vi.fn(() => true);
    const pace = new Pace(stepDown);
    for (let round = 0; round < 40; round += 1) {
      watch(pace, 10, SLOW);
      watch(pace, 10, QUICK);
    }
    expect(stepDown).not.toHaveBeenCalled();
  });

  it('stops asking once there is nothing left to give up', () => {
    const stepDown = vi.fn(() => false);
    watch(new Pace(stepDown), 1000, SLOW);
    expect(stepDown).toHaveBeenCalledOnce();
  });
});
