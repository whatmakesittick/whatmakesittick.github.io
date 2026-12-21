import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { FOOTFALLS } from '../layout';
import { CLOSING_STEP, FIT_KEYS, HEEL_STRIKES } from '../phases';
import { FOOT } from '../skeleton';
import { footPhaseAt } from './feet';
import { DOUBLE_SUPPORT_SECONDS } from './gaitCurve';
import { rolledFoot } from './roll';

const NEAR = 1e-9;
const MILLIMETRE = 1e-3;
const WALK_STRIKES = HEEL_STRIKES.slice(1);
const ANKLE = FOOTFALLS[1].ankle;
const PITCHES = [-40, -20, 10, 20].map(toRadians);

describe('feet', () => {
  it('stands on every footfall right after it lands', () => {
    FOOTFALLS.filter(({ lands }) => lands >= 0).forEach(({ side, lands, ankle }) => {
      const phase = footPhaseAt(side, lands);
      expect(phase.kind).toBe('stance');
      if (phase.kind === 'stance') expect(phase.step.ankle).toEqual(ankle);
    });
  });

  it('keeps both feet down for the double support after each walking strike', () => {
    WALK_STRIKES.forEach(({ lands }) => {
      const during = lands + DOUBLE_SUPPORT_SECONDS - NEAR;
      expect(footPhaseAt('right', during).kind).toBe('stance');
      expect(footPhaseAt('left', during).kind).toBe('stance');
    });
  });

  it('closes the right foot beside the left and steps both back', () => {
    expect(footPhaseAt('right', CLOSING_STEP.lands).kind).toBe('stance');
    expect(footPhaseAt('right', FIT_KEYS.backStepRight - NEAR).kind).toBe('swing');
    expect(footPhaseAt('left', FIT_KEYS.backStepLeft - NEAR).kind).toBe('swing');
    expect(footPhaseAt('left', FIT_KEYS.stood).kind).toBe('stance');
  });

  it('rolls the foot about its heel or its toe hinge without moving that point', () => {
    PITCHES.forEach((pitch) => {
      const { ankle } = rolledFoot(ANKLE, pitch);
      const pivot: [number, number] =
        pitch > 0 ? [FOOT.soleY, FOOT.heelZ] : [FOOT.toeHingeY, FOOT.toeHingeZ];
      const cos = Math.cos(pitch);
      const sin = Math.sin(pitch);
      const y = ankle[1] + pivot[0] * cos + pivot[1] * sin;
      const z = ankle[2] - pivot[0] * sin + pivot[1] * cos;
      expect(Math.abs(y - (ANKLE[1] + pivot[0]))).toBeLessThan(MILLIMETRE);
      expect(Math.abs(z - (ANKLE[2] + pivot[1]))).toBeLessThan(MILLIMETRE);
    });
  });
});
