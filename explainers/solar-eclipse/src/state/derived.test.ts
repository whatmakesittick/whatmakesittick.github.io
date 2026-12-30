import { describe, expect, it } from 'vitest';
import { MONTH_IDS } from '../ids';
import { EVENTS, OPENING, bestView, circumstancesOf, secondsAt, unitAt } from '../model';
import {
  deepestLook,
  discsDay,
  livePhase,
  liveRun,
  liveSpeed,
  liveUt,
  monthOf,
  seenSun,
  shareCovered,
  tarifaUt,
  trackDayOf,
} from './derived';
import type { MomentSource } from './derived';

function at(phase: number, change: Partial<MomentSource> = {}): MomentSource {
  return { ...OPENING, phase, ...change };
}

describe('the run that is on', () => {
  it('is one object for as long as it is the same run', () => {
    expect(liveRun(at(3))).toBe(liveRun(at(90, { preset: 'track', probeKm: 5 })));
    expect(liveRun(at(3))).not.toBe(liveRun(at(3, { sight: 'sun' })));
  });

  it('knows its phase', () => {
    expect(livePhase(at(30))).toBe('africa');
    expect(livePhase(at(30, { sight: 'ground' }))).toBe('thin');
    expect(livePhase(at(50, { event: 'mar8' }))).toBe('miss');
  });
});

describe('the Sun of the gauge', () => {
  it('is the Sun of the place, the same in every sight', () => {
    const space = at(33);
    const ut = liveUt(space);
    const seen = seenSun(space);
    (['ground', 'sun'] as const).forEach((sight) => {
      const run = liveRun({ ...space, sight });
      let [low, high] = [0, 100];
      for (let turn = 0; turn < 50; turn += 1) {
        const middle = (low + high) / 2;
        if (secondsAt(middle, run) < ut) low = middle;
        else high = middle;
      }
      const there = seenSun(at(low, { sight }));
      expect(there.covered).toBeCloseTo(seen.covered, 5);
      expect(there.offset[0]).toBeCloseTo(seen.offset[0], 4);
    });
  });

  it('is the Sun of the marker while there is one', () => {
    const covered = [0, 500, 1500, 3500].map((probeKm) => seenSun(at(50, { probeKm })).covered);
    expect(covered).toEqual(covered.toSorted((a, b) => b - a));
    expect(seenSun(at(50, { probeKm: 0 }))).toMatchObject({ dark: true, eyes: 'off' });
    expect(seenSun(at(50, { probeKm: 500 }))).toMatchObject({ dark: false, eyes: 'on' });
  });

  it('counts as covered whole only in the dark', () => {
    expect(shareCovered(at(50, { sight: 'ground' }))).toBe(1);
    [40.7, 57.9].forEach((unit) =>
      expect(shareCovered(at(unit, { sight: 'ground' })), `${unit}`).toBeLessThan(1),
    );
    expect(shareCovered(at(50, { sight: 'sun', event: 'feb6', place: 'atlantic' }))).toBeLessThan(
      0.9,
    );
  });

  it('is the whole Sun, without advice, when the shadow misses', () => {
    MONTH_IDS.filter((month) => EVENTS[month].result === 'miss').forEach((event) =>
      [0, 50, 100].forEach((phase) => {
        const missed = at(phase, { event, place: 'luxor' });
        expect(seenSun(missed)).toMatchObject({ covered: 0, dark: false, eyes: null });
        expect(shareCovered(missed)).toBe(0);
      }),
    );
  });

  it('is not covered any more once it has set', () => {
    const mecca = at(78, { event: 'last', place: 'mecca' });
    expect(seenSun(mecca)).toMatchObject({ eyes: 'set' });
    expect(seenSun(mecca).covered).toBeGreaterThan(0.1);
    expect(shareCovered(mecca)).toBe(0);
  });
});

describe('the speed of the dark spot', () => {
  it('is there only while the spot is on the Earth', () => {
    expect(liveSpeed(at(2))).toBe('gone');
    expect(liveSpeed(at(50))).toBeGreaterThan(2000);
    expect(liveSpeed(at(50, { event: 'feb6' }))).toBe('gone');
    expect(liveSpeed(at(50, { event: 'mar8' }))).toBe('gone');
  });

  it('has an edge of the Earth on both ends', () => {
    const paces = Array.from({ length: 1001 }, (_, step) => liveSpeed(at(step / 10)));
    const kinds = paces.map((pace) => (typeof pace === 'number' ? 'moving' : pace));
    const turns = kinds.filter((kind, index) => kind !== kinds[index - 1]);
    expect(turns).toEqual(['gone', 'edge', 'moving', 'edge', 'gone']);
  });

  it('knows the edge of the Earth at the best moment of Madrid', () => {
    const run = { event: 'last', place: 'madrid', pinned: true } as const;
    const unit = unitAt(bestView('last', 'madrid').ut, liveRun(at(0, run)));
    expect(liveSpeed(at(unit, run))).toBe('edge');
  });

  it('is gone when the Moon is too far out for a dark spot', () => {
    const luxor = { sight: 'sun', place: 'luxor' } as const;
    expect(liveSpeed(at(50, { ...luxor, moonKm: 360_000 }))).toBeGreaterThan(2000);
    expect(liveSpeed(at(50, { ...luxor, moonKm: 400_000 }))).toBe('gone');
  });
});

describe('the days of the chapters', () => {
  const luxor = { event: 'aug2', place: 'luxor' } as const;

  it('compare the two eclipses of the year from the middle of the track', () => {
    expect(discsDay(OPENING)).toEqual(luxor);
    expect(discsDay({ ...OPENING, sight: 'sun' })).toEqual({ event: 'aug2', place: 'tarifa' });
    expect(discsDay({ ...OPENING, sight: 'sun', place: 'paris' }).place).toBe('luxor');
    expect(discsDay({ ...OPENING, event: 'feb6' })).toEqual({ event: 'feb6', place: 'atlantic' });
    expect(deepestLook(luxor, null).ratio).toBeGreaterThan(1.07);
    expect(deepestLook({ event: 'feb6', place: 'atlantic' }, null).ratio).toBeLessThan(0.94);
  });

  it('lose the dark first and find the ring last, as the Moon moves away', () => {
    const kinds = [381_000, 382_000, 385_000, 388_000, 389_000].map(
      (moonKm) => deepestLook(luxor, moonKm).kind,
    );
    expect(kinds).toEqual(['total', 'partial', 'partial', 'partial', 'ring']);
  });

  it('give every event a month and a track', () => {
    expect(monthOf('last')).toBe('aug2');
    expect(MONTH_IDS.map(monthOf)).toEqual(MONTH_IDS);
    expect([trackDayOf('last'), trackDayOf('mar8')]).toEqual(['last', 'aug2']);
    expect(MONTH_IDS.filter((month) => EVENTS[month].result !== 'miss')).toHaveLength(2);
  });

  it('count down to Tarifa from its own moment, or from the start of the chapter', () => {
    const { c2 } = circumstancesOf('aug2', 'tarifa');
    expect(tarifaUt(at(41, { sight: 'ground' }))).toBeCloseTo(c2 ?? 0);
    expect(tarifaUt(at(80, { event: 'last' }))).toBe(tarifaUt(at(10, { event: 'mar8' })));
  });
});
