import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { ANTENNAS_IDS } from '../ids';
import {
  AIM_RANGE,
  SOURCE_COUNTS,
  SPACING_MM,
  WAVELENGTH_MM,
  beamWidthDeg,
  delayPs,
  strengthShare,
  waveAt,
} from './beam';
import { readPath } from './path';

const FAR = 40;
const TRIP_AIM = 34.3;

const TABLE = [
  { aim: 0, delay: 0, width: 2.2, strength: 100 },
  { aim: 10, delay: 7, width: 2.2, strength: 98 },
  { aim: 20, delay: 15, width: 2.3, strength: 94 },
  { aim: 30, delay: 21, width: 2.5, strength: 87 },
  { aim: TRIP_AIM, delay: 24, width: 2.7, strength: 83 },
  { aim: 45, delay: 30, width: 3.1, strength: 71 },
  { aim: 55, delay: 35, width: 3.8, strength: 57 },
];

function amplitudeAt(angleDeg: number, count: number): number {
  const angle = toRadians(angleDeg);
  return waveAt(FAR * Math.sin(angle), FAR * Math.cos(angle), TRIP_AIM, count).amplitude;
}

describe('beam', () => {
  it('sends waves of 25.62 mm from antennas half a wave apart', () => {
    expect(WAVELENGTH_MM).toBeCloseTo(25.62);
    expect(SPACING_MM).toBeCloseTo(12.8, 1);
  });

  it.each(TABLE)('aims $aim° to the side', (row) => {
    expect(delayPs(row.aim)).toBeCloseTo(row.delay, 0);
    expect(delayPs(-row.aim)).toBe(delayPs(row.aim));
    expect(beamWidthDeg(row.aim)).toBeCloseTo(row.width, 1);
    expect(100 * strengthShare(row.aim)).toBeCloseTo(row.strength, 0);
  });

  it('aims at the first satellite of the trip within its reach', () => {
    const aim = 90 - readPath('ocean', 0).elevationDeg;
    expect(aim).toBeCloseTo(TRIP_AIM, 1);
    expect(aim).toBeLessThan(AIM_RANGE.max);
    expect(AIM_RANGE.min).toBe(-AIM_RANGE.max);
  });

  it('adds the waves of 1, 4 and 16 antennas', () => {
    expect(ANTENNAS_IDS.map((id) => SOURCE_COUNTS[id])).toEqual([1, 4, 16]);
    expect(amplitudeAt(TRIP_AIM, 16)).toBeCloseTo(2);
    expect(amplitudeAt(-TRIP_AIM, 16)).toBeCloseTo(0.02);
    expect(amplitudeAt(0, 16)).toBeCloseTo(0.22);
    expect(amplitudeAt(TRIP_AIM, 4)).toBeCloseTo(0.57);
    expect(amplitudeAt(-TRIP_AIM, 4)).toBeCloseTo(0.1);
    [-TRIP_AIM, 0, TRIP_AIM].forEach((angle) =>
      expect(Math.abs(amplitudeAt(angle, 1) - 0.14)).toBeLessThan(0.02),
    );
  });

  it('leans to the right for a positive aim and to the left for a negative one', () => {
    const strongest = (aim: number) => {
      const angles = Array.from({ length: 121 }, (_, step) => step - 60);
      const strengths = angles.map((angle) => {
        const radians = toRadians(angle);
        return waveAt(FAR * Math.sin(radians), FAR * Math.cos(radians), aim, 16).amplitude;
      });
      return angles[strengths.indexOf(Math.max(...strengths))];
    };
    expect(Math.abs(strongest(30) - 30)).toBeLessThanOrEqual(2);
    expect(Math.abs(strongest(-30) + 30)).toBeLessThanOrEqual(2);
    expect(strongest(0)).toBe(0);
  });

  it('sends nothing below the face of the dish', () => {
    expect(waveAt(0, 0, 0, 1)).toEqual({ amplitude: 0, phase: 0 });
    expect(waveAt(3, -1, 0, 16).amplitude).toBe(0);
  });
});
