import { describe, expect, it } from 'vitest';
import {
  TWIST_AT_FULL_POWER,
  TWIST_SLIDER,
  fieldTwist,
  sliderForTwist,
  trapOutcome,
} from './twist';

describe('twist', () => {
  it('puts the full-power twist in the middle of the slider', () => {
    expect(fieldTwist(TWIST_SLIDER.atFullPower)).toBeCloseTo(TWIST_AT_FULL_POWER);
    expect(fieldTwist(0)).toBe(0);
    expect(fieldTwist(1)).toBe(2);
  });

  it('inverts the slider', () => {
    [0, 0.2, 0.5, 0.9].forEach((slider) =>
      expect(sliderForTwist(fieldTwist(slider))).toBeCloseTo(slider),
    );
  });

  it('buckles from one turn per lap', () => {
    expect(trapOutcome(0.95)).toBe('held');
    expect(trapOutcome(1)).toBe('kink');
  });
});
