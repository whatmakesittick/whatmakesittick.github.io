import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { orbitAt, repairClock, wingHeat } from '../model';
import { formatClock, formatDegrees, formatLight, formatWingNet, formatWingPower } from './format';
import { initTestLocale } from './testing';

describe('space station formats', () => {
  beforeAll(() => initTestLocale());

  it('counts the hours outside during a spacewalk', () => {
    expect(formatClock(repairClock(92 - 1e-9))).toBe(
      t('units.walk', { day: '10', hours: '5', minutes: '27' }),
    );
    expect(formatClock(repairClock(20))).toBe(t('units.notYet'));
  });

  it('writes a true minus sign and no minus zero', () => {
    expect(formatDegrees(-41.2)).toBe(t('units.degrees', { value: '−41' }));
    expect(formatDegrees(-0.3)).toBe(t('units.degrees', { value: '0' }));
  });

  it('never counts down to zero minutes', () => {
    [0, 7.75, 8, 14.99, 15.5].forEach((phase) =>
      expect(formatLight(orbitAt(phase))).not.toContain(' 0 '),
    );
    expect(formatLight(orbitAt(5))).toBe(t('units.nightIn', { value: '13' }));
  });

  it('rounds the heat of a wing to five and calls the hot end theory', () => {
    expect(formatWingPower(wingHeat(-40).sent)).toBe(t('units.kilowatts', { value: '70' }));
    expect(formatWingNet(wingHeat(-40).net)).toBe(t('units.kilowatts', { value: '30' }));
    expect(formatWingNet(wingHeat(0).net)).toBe(t('units.theory', { value: '95' }));
  });
});
