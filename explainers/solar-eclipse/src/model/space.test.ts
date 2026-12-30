import { describe, expect, it } from 'vitest';
import type { Inputs } from '../ids';
import { OPENING } from './assemblyState';
import { EVENTS } from './months';
import { spaceAt } from './space';

const LUXOR_UT = 36_318;

function at(change: Partial<Inputs>, ut: number) {
  return spaceAt({ ...OPENING, ...change }, ut, 'shadow');
}

describe('spaceAt', () => {
  it('has no spot while the shadow has not reached the Earth or never does', () => {
    expect(at({}, 28_000).spot).toBeNull();
    expect(at({}, 28_000).heading).toBeNull();
    expect(at({ event: 'jan7' }, EVENTS.jan7.nearestUt).spot).toBeNull();
  });

  it('knows that Luxor stands in the dark and Kyiv in the pale shadow', () => {
    const covered = (place: 'luxor' | 'kyiv') => at({ pinned: true, place }, LUXOR_UT).pin;
    expect(covered('luxor')?.place).toBe('luxor');
    const [luxor, kyiv] = [covered('luxor'), covered('kyiv')].map((pin) => pin?.at ?? [0, 0, 0]);
    const spot = at({}, LUXOR_UT).spot?.at ?? [9, 9, 9];
    const away = (from: readonly number[]) =>
      Math.hypot(...from.map((value, index) => value - spot[index])) * 6378.137;
    expect(away(luxor)).toBeLessThan(128);
    expect(away(kyiv)).toBeGreaterThan(2000);
  });

  it('shows the tracks only when asked', () => {
    expect(at({}, LUXOR_UT).tracks.shown).toBe(false);
    const shown = at({ preset: 'track', view: { ...OPENING.view, track: true } }, LUXOR_UT).tracks;
    expect(shown).toEqual({ shown: true, chosen: 'aug2' });
  });
});
