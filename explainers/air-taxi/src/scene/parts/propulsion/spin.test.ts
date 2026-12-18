import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { clockAt } from '../../../model/motion';
import { LOOK } from './constants';
import { discLook, phaseFromClock, spinAt, spinTable, visualRpm } from './spin';

const PHASES = [0, 5, 30, 66, 80, 120, 166];

describe('propeller spin', () => {
  it('recovers the scrubber second from the flight clock, also inside the time lapse', () => {
    PHASES.forEach((phase) => expect(phaseFromClock(clockAt(phase))).toBeCloseTo(phase, 4));
  });

  it('integrates a repeatable angle that only grows with the scrubber', () => {
    const table = runNow(spinTable());
    const angles = PHASES.map((phase) => spinAt(table, phase));
    angles.slice(1).forEach((angle, i) => expect(angle).toBeGreaterThan(angles[i]));
    expect(spinAt(table, 70.25)).toBe(spinAt(table, 70.25));
  });

  it('keeps the shown blades slow enough to never strobe at 30 frames a second', () => {
    const degreesPerFrame = (visualRpm(900) * 360) / 60 / 30;
    expect(degreesPerFrame).toBeLessThan(72 / 3);
  });

  it('turns visibly slower on the wing than in the hover', () => {
    expect(visualRpm(253) / visualRpm(700)).toBeLessThan(0.6);
  });

  it('turns blades into a disc between the two speeds', () => {
    expect(discLook(LOOK.blurTo).blur).toBe(1);
    expect(discLook(LOOK.blurFrom).blades).toBe(1);
    const middle = discLook((LOOK.blurFrom + LOOK.blurTo) / 2);
    expect(middle.blur).toBeCloseTo(0.5);
    expect(middle.smear).toBeGreaterThan(discLook(LOOK.blurFrom).smear);
    expect(discLook(0).smear).toBe(0);
  });
});
