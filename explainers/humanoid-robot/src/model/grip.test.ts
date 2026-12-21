import { describe, expect, it } from 'vitest';
import type { FitReading, PartPlace } from '../ids';
import {
  GRIP_SQUEEZE_N,
  HOLD_NEED_N,
  LIFT_SECONDS,
  PART_WEIGHT_N,
  gripAt,
  gripNeedAt,
} from './grip';
import { FIT_KEYS } from './phases';

const NEWTON_DIGITS = 1;
const LIFT_SAMPLES = 100;
const WALKING_SECONDS = 5;
const SLIP_SECONDS = 11.4;
const HALF = 0.5;

function fitIn(place: PartPlace): FitReading {
  return {
    place,
    part: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] },
    fitted: place === 'fitted',
    upperOnPin: false,
    rodOnPin: false,
  };
}

function liftSeconds(): number[] {
  return Array.from(
    { length: LIFT_SAMPLES + 1 },
    (_, i) => FIT_KEYS.reachStart + (i / LIFT_SAMPLES) * LIFT_SECONDS,
  );
}

describe('grip', () => {
  it('weighs the part at 21.6 N and needs 18.0 N to hold it still', () => {
    expect(PART_WEIGHT_N).toBeCloseTo(21.6, NEWTON_DIGITS);
    expect(HOLD_NEED_N).toBeCloseTo(18.0, NEWTON_DIGITS);
    expect(gripNeedAt(WALKING_SECONDS)).toBeCloseTo(HOLD_NEED_N, 9);
  });

  it('needs 23.5 N at the peak of the lift and 18.0 N again after it', () => {
    const peak = Math.max(...liftSeconds().map(gripNeedAt));
    expect(peak).toBeCloseTo(23.5, NEWTON_DIGITS);
    expect(gripNeedAt(FIT_KEYS.reachStart + HALF * LIFT_SECONDS)).toBeCloseTo(peak, 9);
    expect(gripNeedAt(FIT_KEYS.reachStart + LIFT_SECONDS)).toBeCloseTo(HOLD_NEED_N, 9);
  });

  it('squeezes 27 N with the right grip and 19.8 N with the light one', () => {
    expect(GRIP_SQUEEZE_N.right).toBeCloseTo(27, NEWTON_DIGITS);
    expect(GRIP_SQUEEZE_N.light).toBeCloseTo(19.8, NEWTON_DIGITS);
    expect(gripAt(WALKING_SECONDS, 'right', fitIn('hand')).squeeze).toBe(GRIP_SQUEEZE_N.right);
  });

  it('lets the light grip slip during the lift and holds with the right one', () => {
    expect(gripAt(SLIP_SECONDS, 'light', fitIn('hand')).slipping).toBe(true);
    expect(gripAt(WALKING_SECONDS, 'light', fitIn('hand')).slipping).toBe(false);
    liftSeconds().forEach((seconds) =>
      expect(gripAt(seconds, 'right', fitIn('hand')).slipping).toBe(false),
    );
  });

  it('holds the part on its way into the bay', () => {
    const reading = gripAt(FIT_KEYS.upperSeated, 'right', fitIn('path'));
    expect(reading.holding).toBe(true);
    expect(reading.need).toBeCloseTo(HOLD_NEED_N, 9);
  });

  it('keeps the grip on the fitted part until the fingers open', () => {
    const closed = gripAt(FIT_KEYS.pressed, 'right', fitIn('fitted'));
    expect(closed).toMatchObject({ holding: true, squeeze: GRIP_SQUEEZE_N.right });
    expect(closed.need).toBeCloseTo(HOLD_NEED_N, 9);
    expect(gripAt(FIT_KEYS.fingersOpen, 'right', fitIn('fitted')).holding).toBe(false);
  });

  it('reads an empty hand when the part is not in it', () => {
    (['fitted', 'falling', 'floor'] as const).forEach((place) => {
      const reading = gripAt(FIT_KEYS.withdrawn, 'light', fitIn(place));
      expect(reading).toEqual({
        holding: false,
        squeeze: 0,
        need: 0,
        slipping: false,
        partWeight: PART_WEIGHT_N,
      });
    });
  });
});
