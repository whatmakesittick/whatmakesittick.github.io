import { describe, expect, it } from 'vitest';
import type { ShotChoices } from '../ids';
import { PLASMA, axisDistance, toroidalAngle } from './geometry';
import { GYRO_TURNS_PER_LAP, LAPS_PER_UNIT, chargePoint, guidingCentre, pairAt } from './pair';
import { followPair } from './pairPath';
import { HELIUM_RADIUS_M, reactionAt } from './reaction';
import { FULL_POWER } from './shot';
import { trapOutcome } from './twist';

const NO_TWIST: ShotChoices = { twist: 0, ending: 'clean' };
const WOUND: ShotChoices = { twist: 0.5, ending: 'clean' };
const FOLLOWS_SHOT: ShotChoices = { twist: null, ending: 'clean' };
const FLIGHT_STARTS = 21.84;
const SHORT_WHILE = 0.02;

type Section = readonly [outward: number, up: number];

function fromCentre(charge: 'ion' | 'electron', lap: number): Section {
  const path = followPair(0);
  const point = chargePoint(charge, path, lap);
  const centre = guidingCentre(charge, path, lap);
  return [axisDistance(point) - axisDistance(centre), point[1] - centre[1]];
}

function heliumFromCentre(phase: number): Section {
  const { helium } = reactionAt(phase, FULL_POWER.fusion);
  return [axisDistance(helium) - PLASMA.majorRadius - HELIUM_RADIUS_M, helium[1]];
}

function turningSense([outward, up]: Section, [nextOutward, nextUp]: Section): number {
  return Math.sign(outward * nextUp - up * nextOutward);
}

describe('pairAt', () => {
  it('sends the ion up and the electron down, then both away from the axis', () => {
    const path = followPair(0);
    const ion = guidingCentre('ion', path, path.laps);
    const electron = guidingCentre('electron', path, path.laps);
    expect(ion[1]).toBeGreaterThan(0.4);
    expect(electron[1]).toBeCloseTo(-ion[1]);
    const start = axisDistance(guidingCentre('ion', path, 0));
    expect(axisDistance(ion)).toBeGreaterThan(start);
    expect(axisDistance(electron)).toBeGreaterThan(start);
  });

  it('sends the two round the ring in opposite directions', () => {
    const path = followPair(0);
    const start = toroidalAngle(guidingCentre('ion', path, 0));
    expect(toroidalAngle(guidingCentre('ion', path, 0.1))).toBeGreaterThan(start);
    expect(toroidalAngle(guidingCentre('electron', path, 0.1))).toBeLessThan(start);
  });

  it('turns the ion like the helium, which is positive too, and the electron the other way', () => {
    const eighth = 1 / (8 * GYRO_TURNS_PER_LAP);
    const sense = (charge: 'ion' | 'electron') =>
      turningSense(fromCentre(charge, 0), fromCentre(charge, eighth));
    const helium = turningSense(
      heliumFromCentre(FLIGHT_STARTS),
      heliumFromCentre(FLIGHT_STARTS + SHORT_WHILE),
    );
    expect(sense('ion')).toBe(1);
    expect(sense('ion')).toBe(helium);
    expect(sense('electron')).toBe(-helium);
  });

  it('fades out where a longer cycle takes over, so that the pair never jumps', () => {
    const phases = Array.from({ length: 3600 }, (_, step) => step / 100);
    const outcome = (phase: number) => pairAt(phase, FOLLOWS_SHOT).path.outcome;
    const changes = phases.filter((phase) => phase > 0 && outcome(phase) !== outcome(phase - 0.01));
    expect(changes).toHaveLength(2);
    changes.forEach((phase) => {
      expect(pairAt(phase, FOLLOWS_SHOT).strength).toBeLessThan(0.1);
    });
    expect([trapOutcome(0.157), trapOutcome(0.158)]).toEqual(['lost', 'held']);
  });

  it('hits the wall on the camera side', () => {
    const path = followPair(0);
    expect(guidingCentre('ion', path, path.laps)[2]).toBeGreaterThan(0);
    expect(guidingCentre('electron', path, path.laps)[2]).toBeGreaterThan(0);
  });

  it('lights the wall only after a hit', () => {
    const { laps } = followPair(0);
    expect(pairAt((laps - 0.2) / LAPS_PER_UNIT, NO_TWIST).contactGlow).toBe(0);
    expect(pairAt((laps + 0.1) / LAPS_PER_UNIT, NO_TWIST).contactGlow).toBeGreaterThan(0);
  });

  it('keeps a held pair off the wall', () => {
    const { path, contactGlow, ion } = pairAt(1.5, WOUND);
    expect(path.outcome).toBe('held');
    expect(contactGlow).toBe(0);
    expect(ion.contact).toBeNull();
  });
});
