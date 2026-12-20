import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { FIT_IDS, GAIT_IDS, GRIP_IDS } from '../ids';
import type { FitId, GaitId, GripId, PartPlace, RobotReading } from '../ids';
import { KNEE_RATING_N, KNEE_STROKE_RAD, kneeLinkage } from './knee';
import { CYCLE_SECONDS, FIT_KEYS, phaseAt } from './phases';
import { robotAt } from './robot';
import type { RobotChoices } from './robot';

const SAMPLES_PER_SECOND = 10;
const SAMPLES = CYCLE_SECONDS * SAMPLES_PER_SECOND + 1;
const FITTED_KNEE_DEG = 8;
const KNEE_BEND_RAD = toRadians(60);
const BENT_SECONDS = 5;
const WALKING_SECONDS = 5;
const EXACT = 9;
const SHORTEST_M = kneeLinkage(KNEE_STROKE_RAD).actuatorLength;
const LONGEST_M = kneeLinkage(0).actuatorLength;
const LENGTH_TOLERANCE_M = 1e-9;

const SEAT_ENDS: Readonly<Record<FitId, number>> = {
  clean: FIT_KEYS.rodSeated,
  miss: FIT_KEYS.missRodSeated,
};

function seconds(): number[] {
  return Array.from({ length: SAMPLES }, (_, i) => i / SAMPLES_PER_SECOND);
}

function choicesFor(fit: FitId, gait: GaitId, grip: GripId): RobotChoices {
  return { fit, gait, grip, kneeBend: null };
}

function everyChoice(): RobotChoices[] {
  return FIT_IDS.flatMap((fit) =>
    GAIT_IDS.flatMap((gait) => GRIP_IDS.map((grip) => choicesFor(fit, gait, grip))),
  );
}

function numbersIn(value: unknown): number[] {
  if (typeof value === 'number') return [value];
  if (value === null || typeof value !== 'object') return [];
  return Object.values(value).flatMap(numbersIn);
}

function heldPlace(at: number): PartPlace | null {
  if (at < FIT_KEYS.prePin) return 'hand';
  if (at < FIT_KEYS.pressed) return 'path';
  if (at > FIT_KEYS.pressed) return 'fitted';
  return null;
}

function droppedPlace(reading: RobotReading): boolean {
  const { place } = reading.fit;
  if (reading.seconds < FIT_KEYS.liftSlip) return place === 'hand';
  return place === 'falling' || place === 'floor';
}

describe('robotAt', () => {
  it('gives finite numbers everywhere for every choice', () => {
    everyChoice().forEach((choices) =>
      seconds().forEach((at) =>
        numbersIn(robotAt(at, choices)).forEach((value) =>
          expect(Number.isFinite(value)).toBe(true),
        ),
      ),
    );
  });

  it('echoes the clock seconds, the phase and the motion choices without the grip', () => {
    seconds().forEach((at) => {
      const reading = robotAt(at, choicesFor('miss', 'flat', 'light'));
      expect(reading.seconds).toBe(at);
      expect(reading.phase).toBe(phaseAt(at));
      expect(reading.choices).toEqual({ fit: 'miss', gait: 'flat', kneeBend: null });
    });
  });

  it('carries the part in the hand, along the path and into the bay with the right grip', () => {
    FIT_IDS.forEach((fit) =>
      seconds().forEach((at) => {
        const reading = robotAt(at, choicesFor(fit, 'gen2', 'right'));
        const expected = heldPlace(at);
        if (expected) expect(reading.fit.place).toBe(expected);
        expect(reading.fit.fitted).toBe(at >= SEAT_ENDS[fit]);
      }),
    );
  });

  it('drops the part with the light grip and leaves the unfinished robot asleep', () => {
    FIT_IDS.forEach((fit) =>
      seconds().forEach((at) => {
        const reading = robotAt(at, choicesFor(fit, 'gen2', 'light'));
        expect(droppedPlace(reading)).toBe(true);
        expect(reading.fit.fitted).toBe(false);
        expect(reading.unfinished.light).toBe(0);
        expect(reading.unfinished.knee.angle).toBeCloseTo(toRadians(FITTED_KNEE_DEG), EXACT);
      }),
    );
    expect(robotAt(CYCLE_SECONDS, choicesFor('clean', 'gen2', 'light')).fit.place).toBe('floor');
  });

  it('wakes the unfinished robot once the part is fitted', () => {
    const flexed = robotAt(FIT_KEYS.flexPeak, choicesFor('clean', 'gen2', 'right'));
    expect(flexed.unfinished.knee.angle).toBeGreaterThan(toRadians(FITTED_KNEE_DEG));
    expect(robotAt(FIT_KEYS.lightOn, choicesFor('miss', 'gen2', 'right')).unfinished.light).toBe(1);
    expect(
      robotAt(FIT_KEYS.flexPeak, choicesFor('clean', 'gen2', 'right')).unfinished.knee.legLoad,
    ).toBe(0);
  });

  it('keeps the knee push within the actuator rating and its length within the stroke', () => {
    everyChoice().forEach((choices) =>
      seconds().forEach((at) => {
        const { knee, balance } = robotAt(at, choices);
        expect(knee.legLoad).toBe(balance.groundRight);
        expect(knee.pushLinkage).toBeGreaterThanOrEqual(0);
        expect(knee.pushLinkage).toBeLessThanOrEqual(KNEE_RATING_N);
        expect(knee.actuatorLength).toBeGreaterThanOrEqual(SHORTEST_M - LENGTH_TOLERANCE_M);
        expect(knee.actuatorLength).toBeLessThanOrEqual(LONGEST_M + LENGTH_TOLERANCE_M);
      }),
    );
  });

  it('reads the grip only while the hand holds the part', () => {
    const walking = robotAt(WALKING_SECONDS, choicesFor('clean', 'gen2', 'right'));
    expect(walking.grip.holding).toBe(true);
    const released = robotAt(FIT_KEYS.withdrawn, choicesFor('clean', 'gen2', 'right'));
    expect(released.grip.holding).toBe(false);
    expect(released.fingerClose).toBeLessThan(walking.fingerClose);
    seconds().forEach((at) => {
      const { fingerClose } = robotAt(at, choicesFor('clean', 'gen2', 'right'));
      expect(fingerClose).toBeGreaterThanOrEqual(0);
      expect(fingerClose).toBeLessThanOrEqual(1);
    });
  });

  it('follows a set knee bend with both feet down', () => {
    const reading = robotAt(BENT_SECONDS, {
      ...choicesFor('clean', 'gen2', 'right'),
      kneeBend: KNEE_BEND_RAD,
    });
    expect(reading.knee.angle).toBeCloseTo(KNEE_BEND_RAD, EXACT);
    expect(reading.balance.leftDown && reading.balance.rightDown).toBe(true);
  });
});
