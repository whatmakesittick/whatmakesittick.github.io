import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { CITY_IDS } from '../ids';
import { CYCLE, outlookOf } from '../model';
import {
  daysText,
  electronSpeedText,
  kilometresText,
  nanoteslaText,
  ringAngleText,
  ringDistanceText,
  shieldText,
  sinceText,
  thinnerText,
} from './format';
import { initTestLocale } from './testing';

const km = (value: string) => t('units.kilometres', { value });
const kms = (value: string) => t('units.kilometresPerSecond', { value });
const nT = (value: string) => t('units.nanotesla', { value });

describe('the texts of the numbers', () => {
  beforeAll(() => initTestLocale());

  it('count to the snap and from it, or say that there is none', () => {
    const since = (phase: number) => sinceText({ imf: 'south', phase });
    expect(since(22)).toBe(t('units.after', { minutes: '0', seconds: '00' }));
    expect(since(0)).toBe(t('units.before', { minutes: '10', seconds: '03' }));
    expect(since(38)).toBe(t('units.after', { minutes: '1', seconds: '36' }));
    expect(since(CYCLE)).toBe(t('units.after', { minutes: '49', seconds: '57' }));
    expect(sinceText({ imf: 'north', phase: 50 })).toBe(t('units.noSnap'));
  });

  it('round the field to ten, with a true minus and no minus nothing', () => {
    expect([-183, -4, 0, 12].map(nanoteslaText)).toEqual(['−180', '0', '0', '10'].map(nT));
  });

  it('round what nobody can measure to the kilometre', () => {
    expect(shieldText(63_710)).toBe(km('64,000'));
    expect(kilometresText(112.3)).toBe(km('112'));
    expect([8_430, 41_900].map(electronSpeedText)).toEqual(['8,400', '42,000'].map(kms));
    expect(daysText(4.449)).toBe(t('units.days', { value: '4.4' }));
    expect(thinnerText(21_300_000)).toBe(t('units.thinner', { value: '21 million' }));
  });

  it('say where the ring stands from every city, in a quiet night and in a storm', () => {
    const outlooks = CITY_IDS.flatMap((city) => [null, 5, 9].map((kp) => outlookOf(city, kp)));
    outlooks.forEach((outlook) => {
      const { verdict, distanceKm } = outlook;
      expect(ringDistanceText(outlook) === t('units.underRing')).toBe(distanceKm === 0);
      expect(ringAngleText(outlook) === t('units.overhead')).toBe(verdict === 'overhead');
      expect(ringAngleText(outlook) === t('units.belowHorizon')).toBe(verdict === 'none');
    });
    const lowest = { ...outlooks[0], angleDeg: 7.6 };
    expect(ringAngleText({ ...lowest, verdict: 'low' })).toBe(t('units.degrees', { value: '8' }));
    expect(ringAngleText({ ...lowest, verdict: 'red' })).toBe(t('units.redUpTo', { value: '8' }));
    const at = (distanceKm: number) => ringDistanceText({ ...outlooks[0], distanceKm });
    expect([447, 2_449].map(at)).toEqual(['450', '2,400'].map(km));
  });
});
