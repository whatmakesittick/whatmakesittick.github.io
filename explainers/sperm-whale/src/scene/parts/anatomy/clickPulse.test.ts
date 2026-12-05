import { describe, expect, it } from 'vitest';
import { envelope, pulseFrame, runShare } from './clickPulse';

const shareAt = (parameter: number) => parameter / 10;
const MID_CYCLE = 0.5;

describe('click pulse', () => {
  it('fades in and out within one loop', () => {
    expect(envelope(0)).toBe(0);
    expect(envelope(1)).toBe(0);
    expect(envelope(MID_CYCLE)).toBe(1);
    expect(runShare(0)).toBe(0);
    expect(runShare(1)).toBe(1);
  });

  it('flashes the lips without a travelling pulse on the lips step', () => {
    const frame = pulseFrame('lips', 0.3, shareAt);
    expect(frame.strength).toBe(0);
    expect(frame.lipsFlash).toBeCloseTo(1, 6);
  });

  it('runs the pulse along its own leg with the earlier legs faintly lit', () => {
    const back = pulseFrame('back', MID_CYCLE, shareAt);
    expect(back.head).toBeGreaterThan(0);
    expect(back.head).toBeLessThan(1);
    expect(back.trail).toBe(0);
    expect(back.organ.strength).toBeGreaterThan(0);
    expect(back.organ.share).toBeCloseTo(shareAt(back.head), 6);

    const forward = pulseFrame('forward', MID_CYCLE, shareAt);
    expect(forward.legStart).toBe(2);
    expect(forward.head).toBeGreaterThan(2);
    expect(forward.head).toBeLessThan(3);
    expect(forward.trail).toBeGreaterThan(0);
    expect(forward.junk.strength).toBeGreaterThan(0);
    expect(forward.organ.strength).toBe(0);
  });

  it('flashes the frontal sac on the bounce and grows the ring on the way out', () => {
    expect(pulseFrame('bounce', 0.3, shareAt).sacFlash).toBeGreaterThan(0.5);
    const early = pulseFrame('out', 0.2, shareAt);
    const late = pulseFrame('out', 0.7, shareAt);
    expect(late.ring).toBeGreaterThan(early.ring);
    expect(late.head).toBeGreaterThan(3);
  });
});
