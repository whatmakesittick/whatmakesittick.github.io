import { describe, expect, it } from 'vitest';
import type { Inputs } from '../ids';
import { SIGHT_IDS } from '../ids';
import { CYCLE, OPENING } from '../model';
import { CAPTURE_UNITS, STAND_UNITS, changed, hasEnded, unitWithin } from './rules';
import type { Wish } from './rules';

function after(state: Partial<Inputs>, wish: Wish): Inputs {
  const before = { ...OPENING, ...state };
  return { ...before, ...changed(before, wish) };
}

describe('what fits together', () => {
  it('leaves the ring of another storm behind on the ground and in the field', () => {
    const storm = { sight: 'orbit', kp: 9, turned: true } as const;
    (['ground', 'field'] as const).forEach((sight) =>
      expect(after(storm, { sight })).toMatchObject({ kp: null, turned: false }),
    );
    expect(after(storm, { city: 'kyiv' })).toMatchObject({ kp: 9, turned: true });
  });

  it('comes back to Churchill, with the camera, when it leaves the ground', () => {
    const away = { sight: 'ground', standKm: 600, capture: 'eye' } as const;
    (['orbit', 'field'] as const).forEach((sight) =>
      expect(after(away, { sight })).toMatchObject({ standKm: null, capture: 'camera' }),
    );
    expect(after(away, { exposureStep: 2 })).toMatchObject({ standKm: 600, capture: 'eye' });
  });

  it('draws the lines in the field, and puts them away on the way out', () => {
    const lines = { ...OPENING.view, lines: true };
    expect(after({}, { sight: 'field' }).view.lines).toBe(true);
    expect(after({ sight: 'field', view: lines }, { sight: 'orbit' }).view.lines).toBe(false);
    expect(after({ sight: 'ground', view: lines }, { sight: 'orbit' }).view.lines).toBe(true);
  });

  it('keeps lines that the reader has put away in the field', () => {
    expect(after({ sight: 'field' }, { imf: 'north' }).view.lines).toBe(false);
  });

  it('keeps the same view when nothing in it changes', () => {
    SIGHT_IDS.forEach((sight) =>
      expect(changed({ sight, view: OPENING.view }, { sight }).view).toBe(OPENING.view),
    );
  });

  it('keeps the energy and the filter in every place', () => {
    SIGHT_IDS.forEach((sight) =>
      expect(after({ energyStep: 3, filter: 'red' }, { sight })).toMatchObject({
        energyStep: 3,
        filter: 'red',
      }),
    );
  });
});

describe('the moment', () => {
  it('stays where the slider has something to show, and goes there otherwise', () => {
    expect([49, 50, 64, 80, 81].map((unit) => unitWithin(unit, STAND_UNITS))).toEqual([
      56, 50, 64, 80, 56,
    ]);
    expect([0, 39, 40, CYCLE].map((unit) => unitWithin(unit, CAPTURE_UNITS))).toEqual([
      86, 86, 40, 100,
    ]);
  });

  it('has ended only at rest at the end', () => {
    expect(hasEnded({ playing: false, phase: CYCLE })).toBe(true);
    expect(hasEnded({ playing: true, phase: CYCLE })).toBe(false);
    expect(hasEnded({ playing: false, phase: 99 })).toBe(false);
  });
});
