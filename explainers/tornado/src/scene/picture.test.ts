import { describe, expect, it } from 'vitest';
import { OPENING } from '../model/assemblyState';
import { unitOf } from '../model/clock';
import { pictureOf } from './picture';

const MOMENT = { ...OPENING, phase: unitOf('cone') };

describe('the picture on the stage', () => {
  it('keeps the arrows of the wind out of the way of the ride', () => {
    expect(pictureOf(MOMENT).air.ladder).toBe(true);
    expect(pictureOf(MOMENT, 3)).toMatchObject({ ride: 3, view: 'whole', air: { ladder: false } });
  });
});
