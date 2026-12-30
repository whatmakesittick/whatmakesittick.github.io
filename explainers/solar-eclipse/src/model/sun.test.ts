import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import { OPENING } from './assemblyState';
import { circumstancesOf } from './local';
import { sunAt } from './sun';

const { c2, c3, max } = circumstancesOf('aug2', 'tarifa');
const INPUTS = { ...OPENING, sight: 'sun', preset: 'corona' } as const;

describe('sunAt', () => {
  it('takes the filter off 20 s before the dark and puts it back 20 s after it', () => {
    const filter = (ut: number) => sunAt(INPUTS, ut).filter;
    expect(filter((c2 ?? 0) - 21)).toBe(true);
    expect(filter((c2 ?? 0) - 19)).toBe(false);
    expect(filter((c3 ?? 0) + 19)).toBe(false);
    expect(filter((c3 ?? 0) + 21)).toBe(true);
  });

  it('keeps the filter on for a ring, a partial eclipse and the glasses', () => {
    expect(sunAt({ ...INPUTS, event: 'feb6', place: 'atlantic' }, 57_576).filter).toBe(true);
    expect(sunAt({ ...INPUTS, place: 'paris' }, 32_475).filter).toBe(true);
    const glasses = { ...INPUTS.view, glasses: true };
    expect(sunAt({ ...INPUTS, view: glasses }, max).filter).toBe(true);
  });

  it('knows where the light goes out and where it comes back', () => {
    const { contacts } = sunAt(INPUTS, max);
    expect(Math.abs(toDegrees(contacts?.second ?? 0) - 151)).toBeLessThan(1);
    expect(Math.abs(toDegrees(contacts?.third ?? 0) - 5)).toBeLessThan(1);
    expect(sunAt({ ...INPUTS, place: 'paris' }, 32_475).contacts).toBeNull();
  });

  it('outlines the hidden Sun in the chapter on the two discs', () => {
    expect(sunAt({ ...INPUTS, preset: 'discs' }, max).outline).toBe(true);
    expect(sunAt(INPUTS, max).outline).toBe(false);
  });
});
