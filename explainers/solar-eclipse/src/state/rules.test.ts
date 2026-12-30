import { describe, expect, it } from 'vitest';
import { EVENT_IDS, PLACE_IDS, SIGHT_IDS } from '../ids';
import { EARLY_UNIT, MIDDLE_UNIT, OPENING, runOf, secondsAt, seesTheSun } from '../model';
import { changed, fitted, hasEnded } from './rules';
import type { Placed } from './rules';

const MINUTE_S = 60;

function placed(change: Partial<Placed> = {}): Placed {
  return { ...OPENING, phase: 30, ...change };
}

function utOf(state: Placed): number {
  return secondsAt(state.phase, runOf(state));
}

describe('what fits together', () => {
  it('stands at Tarifa on the ground, on the day of the eclipse', () => {
    const ground = fitted({
      ...OPENING,
      sight: 'ground',
      event: 'oct29',
      place: 'kyiv',
      moonKm: 400_000,
    });
    expect(ground).toMatchObject({ event: 'aug2', place: 'tarifa', moonKm: null });
  });

  it('looks through the telescope only where there is an eclipse to see', () => {
    EVENT_IDS.forEach((event) =>
      PLACE_IDS.forEach((place) => {
        const seen = fitted({ ...OPENING, sight: 'sun', event, place });
        expect(['aug2', 'last', 'feb6']).toContain(seen.event);
        expect(seesTheSun(seen.event, seen.place), `${event} ${place}`).toBe(true);
        expect(seen.place === 'atlantic').toBe(seen.event === 'feb6');
        expect(fitted(seen)).toEqual(seen);
      }),
    );
  });

  it('leaves behind what another sight cannot show', () => {
    const space = { ...OPENING, distance: 'true', probeKm: 500, pinned: true } as const;
    (['ground', 'sun'] as const).forEach((sight) =>
      expect(fitted({ ...space, sight })).toMatchObject({
        distance: 'near',
        probeKm: null,
        pinned: false,
      }),
    );
    const telescope = {
      ...OPENING,
      place: 'atlantic',
      moonKm: 400_000,
      gaze: 'floor',
      view: { track: false, glasses: true, labels: true },
    } as const;
    expect(fitted(telescope)).toMatchObject({
      place: 'tarifa',
      moonKm: null,
      gaze: 'sky',
      view: { glasses: false },
    });
  });

  it('sees February from the ship also in space', () => {
    expect(fitted({ ...OPENING, event: 'feb6', place: 'luxor' }).place).toBe('atlantic');
    expect(fitted({ ...OPENING, event: 'mar8', place: 'luxor' }).place).toBe('luxor');
  });
});

describe('the one clock', () => {
  it('keeps the moment when the sight changes, from everywhere to everywhere', () => {
    for (let phase = 27; phase < 40; phase += 0.5) {
      const start = placed({ phase });
      SIGHT_IDS.forEach((sight) => {
        const there = changed(start, { sight });
        expect(utOf(there)).toBeCloseTo(utOf(start), 3);
        expect(utOf(changed(there, { sight: 'space' }))).toBeCloseTo(utOf(start), 3);
      });
    }
  });

  it('keeps the scrubber where it is while the run stays the same', () => {
    const state = placed({ phase: 41.7 });
    expect(changed(state, { exposure: 3 }).phase).toBe(41.7);
    expect(changed(state, { distance: 'true' }).phase).toBe(41.7);
    expect(changed(changed(state, { sight: 'ground' }), { sight: 'sun' }).phase).toBeCloseTo(
      changed(state, { sight: 'sun' }).phase,
    );
  });

  it('goes early into an eclipse that is not on at this moment', () => {
    expect(changed(placed({ phase: 90 }), { sight: 'ground' }).phase).toBe(EARLY_UNIT);
  });

  it('starts another eclipse in its middle, and takes a unit that is named', () => {
    expect(changed(placed(), { event: 'mar8' }).phase).toBe(MIDDLE_UNIT);
    expect(changed(placed(), { event: 'mar8' }, 12).phase).toBe(12);
    expect(changed(placed({ phase: 60, event: 'mar8' }), { sight: 'sun' })).toMatchObject({
      event: 'aug2',
      phase: MIDDLE_UNIT,
    });
  });

  it('is the same clock at two places', () => {
    const luxor = placed({ sight: 'sun', place: 'luxor', phase: 30 });
    const tarifa = changed(luxor, { place: 'tarifa' });
    expect(Math.abs(utOf(tarifa) - utOf(luxor))).toBeLessThan(MINUTE_S);
  });
});

describe('the end', () => {
  it('is reached only by a clock that stands', () => {
    expect(hasEnded({ playing: false, phase: 100 })).toBe(true);
    expect(hasEnded({ playing: true, phase: 100 })).toBe(false);
    expect(hasEnded({ playing: false, phase: 99 })).toBe(false);
  });
});
