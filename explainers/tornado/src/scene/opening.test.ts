import { describe, expect, it, vi } from 'vitest';
import { OpeningTrial } from './opening';
import type { Verdict } from './opening';

interface Machine {
  readonly frameMs: number;
  readonly furnishedAfterMs: number;
}

function open({ frameMs, furnishedAfterMs }: Machine): readonly [Verdict, number] {
  let now = 0;
  let finished = 0;
  const trial = new OpeningTrial(
    { next: () => finished, isCrowded: () => false, dispose: () => {} },
    () => now,
  );
  for (;;) {
    now += frameMs;
    finished += 1;
    if (now >= furnishedAfterMs) trial.furnished();
    const verdict = trial.frame();
    if (verdict !== 'waiting') return [verdict, now];
  }
}

describe('the trial before the first ride', () => {
  it('lets a smooth machine ride after a short look', () => {
    const [verdict, after] = open({ frameMs: 16, furnishedAfterMs: 100 });
    expect(verdict).toBe('smooth');
    expect(after).toBeLessThan(600);
  });

  it('opens on the picture of the chapter on a slow machine', () => {
    expect(open({ frameMs: 60, furnishedAfterMs: 100 })[0]).toBe('slow');
    expect(open({ frameMs: 900, furnishedAfterMs: 100 })[0]).toBe('slow');
  });

  it('does not wait for ever for the fine pictures, nor for a card that draws nothing', () => {
    expect(open({ frameMs: 16, furnishedAfterMs: Infinity })).toEqual([
      'smooth',
      expect.closeTo(1750, -2),
    ]);
    let now = 0;
    const stuck = new OpeningTrial(
      { next: () => 0, isCrowded: () => false, dispose: () => {} },
      () => now,
    );
    stuck.furnished();
    expect(stuck.frame()).toBe('waiting');
    now = 3100;
    expect(stuck.frame()).toBe('slow');
  });

  it('holds the next picture back while the card is behind, but not for ever', () => {
    let now = 0;
    const frames = { next: () => 0, isCrowded: () => true, dispose: () => {} };
    const trial = new OpeningTrial(frames, () => now);
    expect(trial.isCrowded()).toBe(false);
    trial.frame();
    expect(trial.isCrowded()).toBe(true);
    now = 3100;
    expect(trial.isCrowded()).toBe(false);
  });

  it('gives its counter back', () => {
    const dispose = vi.fn();
    new OpeningTrial({ next: () => 0, isCrowded: () => false, dispose }).dispose();
    expect(dispose).toHaveBeenCalledOnce();
  });
});
