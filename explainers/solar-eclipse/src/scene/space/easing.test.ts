import { describe, expect, it } from 'vitest';
import { Ease } from './easing';

const SECONDS = 0.5;

describe('an ease', () => {
  it('walks to its goal in its own time and then rests', () => {
    const ease = new Ease(SECONDS, false);
    ease.aim(1);
    expect(ease.advance(SECONDS / 2)).toBe(true);
    expect(ease.value).toBeCloseTo(0.5);
    expect(ease.advance(SECONDS)).toBe(true);
    expect(ease.value).toBe(1);
    expect(ease.advance(SECONDS)).toBe(false);
  });

  it('turns round halfway', () => {
    const ease = new Ease(SECONDS, false);
    ease.aim(1);
    ease.advance(SECONDS / 2);
    ease.aim(0);
    ease.advance(SECONDS / 4);
    expect(ease.value).toBeCloseTo(0.25);
  });

  it('jumps for a reader who wants no motion', () => {
    const ease = new Ease(SECONDS, true);
    ease.aim(1);
    expect(ease.value).toBe(1);
    expect(ease.advance(SECONDS)).toBe(false);
  });

  it('finishes on demand', () => {
    const ease = new Ease(SECONDS, false);
    ease.aim(1);
    ease.finish();
    expect(ease.value).toBe(1);
  });
});
