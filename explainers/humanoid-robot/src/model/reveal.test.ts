import { describe, expect, it } from 'vitest';
import { shellRevealAt } from './reveal';

describe('shellRevealAt', () => {
  it('holds the full shell, fades it by 3 s and keeps it gone', () => {
    expect(shellRevealAt(0)).toBe(1);
    expect(shellRevealAt(0.4)).toBe(1);
    expect(shellRevealAt(1.7)).toBeCloseTo(0.5, 9);
    expect(shellRevealAt(3)).toBe(0);
    expect(shellRevealAt(10)).toBe(0);
  });

  it('only fades on the way forward', () => {
    const samples = [0.5, 1, 1.5, 2, 2.5].map(shellRevealAt);
    samples.slice(1).forEach((share, i) => expect(share).toBeLessThan(samples[i]));
  });
});
