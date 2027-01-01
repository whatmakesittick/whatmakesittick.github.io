import { describe, expect, it } from 'vitest';
import { flashAt } from './lightning';

const STEP_S = 0.02;
const WATCHED_S = 300;

describe('flashAt', () => {
  const strengths = Array.from(
    { length: WATCHED_S / STEP_S },
    (_, n) => flashAt(n * STEP_S).strength,
  );

  it('stays dark most of the time and never passes full strength', () => {
    const lit = strengths.filter((strength) => strength > 0.05);
    expect(lit.length / strengths.length).toBeLessThan(0.25);
    expect(Math.max(...strengths)).toBeLessThanOrEqual(1);
  });

  it('never flickers more than twice in a second', () => {
    const rises = strengths.flatMap((strength, n) =>
      strength > 0.2 && (strengths[n - 1] ?? 0) <= 0.2 ? [n * STEP_S] : [],
    );
    rises.forEach((rise) =>
      expect(rises.filter((other) => other >= rise && other < rise + 1).length).toBeLessThan(3),
    );
    expect(rises.length).toBeGreaterThan(WATCHED_S / 10);
  });
});
