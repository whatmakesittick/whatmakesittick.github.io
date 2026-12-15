import { beforeAll, describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { G } from '../model';
import {
  formatBattery,
  formatCentimetres,
  formatKgf,
  formatKmh,
  formatMetres,
  formatMinutes,
  formatPower,
  formatSpread,
  formatThrust,
  formatTilt,
  formatTimesWeight,
} from './format';
import { TEST_LOCALE, initTestLocale, thrustText } from './testing';

const { units, readouts } = TEST_LOCALE;

function unit(template: string, value: string): string {
  return template.replace('{{value}}', value);
}

describe('formats', () => {
  beforeAll(() => initTestLocale());

  it('gives thrust in whole kgf of the full thrust', () => {
    expect(formatThrust(130.4 * G, 300 * G)).toBe(thrustText(130, 300));
    expect(formatThrust(129.6 * G, 270 * G)).toBe(thrustText(130, 270));
    expect(formatKgf(12.6)).toBe(unit(units.kgf, '13'));
    expect(formatSpread(5.66)).toBe(unit(units.kgf, '5.7'));
  });

  it('gives power in whole kilowatts and the battery with minutes to one decimal', () => {
    expect(formatPower(28_400)).toBe(unit(units.kilowatts, '28'));
    expect(formatBattery(0.9849, 9.24)).toBe('98 %, 9.2 min of hover');
    expect(formatMinutes(13.66)).toBe(unit(units.minutes, '13.7'));
  });

  it('names the tilt nose down, nose up or level', () => {
    expect(formatTilt(toRadians(1.76))).toBe(unit(units.noseDown, '1.8'));
    expect(formatTilt(toRadians(-13.36))).toBe(unit(units.noseUp, '13.4'));
    expect(formatTilt(toRadians(0.049))).toBe(readouts.level);
    expect(formatTilt(toRadians(-0.049))).toBe(readouts.level);
    expect(formatTilt(toRadians(0.05))).toBe(unit(units.noseDown, '0.1'));
  });

  it('gives height to a tenth, speed in whole km/h and shifts in whole cm', () => {
    expect(formatMetres(3)).toBe(unit(units.metres, '3.0'));
    expect(formatMetres(-0.0001)).toBe(unit(units.metres, '0.0'));
    expect(formatKmh(8)).toBe(unit(units.kmh, '29'));
    expect(formatCentimetres(0.0438)).toBe(unit(units.centimetres, '4'));
    expect(formatTimesWeight(300 / 130)).toBe(unit(units.timesWeight, '2.3'));
  });
});
