import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { isFilled } from '@core/ui/page.testkit';
import { RECORD_IDS } from '../ids';
import { GUST_RANGE } from '../model/damage';
import { SPREAD_RANGE } from '../model/funnel';
import { RADAR_RANGE, beamAt } from '../model/radar';
import { SWIRL_RANGE, ringAt } from '../model/vortex';
import { SHEAR_RANGE } from '../model/wind';
import {
  baseText,
  beamHeightText,
  beamWidthText,
  damageText,
  distanceText,
  gustText,
  pushText,
  recordText,
  rideHeightText,
  rideWindText,
  ringText,
  sameWindText,
  shearText,
  sightText,
  spreadText,
  stepText,
  stormText,
  swirlText,
  tipText,
  turnText,
  widthText,
  windText,
} from './format';
import { initTestLocale } from './testing';

interface Range {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

function along({ min, max, step }: Range, read: (value: number) => readonly string[]): string[] {
  const texts: string[] = [];
  for (let value = min; value <= max; value += step) texts.push(...read(value));
  return texts;
}

describe('the texts of the readouts', () => {
  beforeAll(() => initTestLocale());

  it('rounds to what is known', () => {
    expect(windText(61.9)).toBe('about 220 km/h');
    expect(widthText(157)).toBe('about 155 m');
    expect(widthText(0)).toBe(t('units.none'));
    expect(shearText(30)).toBe('30 m/s, 110 km/h');
    expect(gustText(100)).toBe('100 km/h');
    expect(ringText(1000)).toBe('1,000 m from the centre');
    expect(spreadText(7.5)).toBe('7.5 °C');
    expect(baseText(8)).toBe('about 1,000 m');
    expect(distanceText(65)).toBe('65 km');
  });

  it('counts a turn in minutes, and in seconds when it gets short', () => {
    expect(turnText(ringAt(1000))).toBe('about 7 min');
    expect(turnText({ ...ringAt(1000), turnSeconds: 89 })).toBe('about 89 s');
  });

  it('changes to kilometres from a thousand metres on', () => {
    expect([beamHeightText(beamAt(65)), beamWidthText(beamAt(65))]).toEqual([
      'about 820 m',
      'about 1.0 km',
    ]);
  });

  it('says where the funnel ends', () => {
    expect(tipText(8)).toBe(t('units.funnel.ground'));
    expect(tipText(16)).toMatch(/^ends \d+ m above the ground$/);
  });

  it('names a step only from the first step of the scale on', () => {
    expect([stepText(100), damageText(100), pushText(100)]).toEqual([
      t('units.step.none'),
      t('units.damage.d0'),
      'about 50 kg',
    ]);
    expect(stepText(GUST_RANGE.max)).toBe('EF5');
  });

  it('counts the height of the ride in steps that the eye can follow', () => {
    expect([1.7, 43, 517, 2310].map(rideHeightText)).toEqual(
      ['about 2 m', 'about 45 m', 'about 520 m', 'about 2.3 km'].map((value) =>
        t('ride.height', { value }),
      ),
    );
    expect(rideWindText(60)).toBe(t('ride.wind', { value: windText(60) }));
  });

  it('has a full text at every step of every slider', () => {
    const texts = [
      ...along(SHEAR_RANGE, (at) => [
        shearText(at),
        stormText('name', at),
        stormText('rain', at),
        stormText('life', at),
      ]),
      ...along(SPREAD_RANGE, (at) => [spreadText(at), baseText(at), tipText(at)]),
      ...along(SWIRL_RANGE, (at) => [
        swirlText('name', at),
        swirlText('middle', at),
        swirlText('width', at),
      ]),
      ...along(GUST_RANGE, (at) => [gustText(at), stepText(at), damageText(at), pushText(at)]),
      ...along(RADAR_RANGE, (at) => [
        beamHeightText(beamAt(at)),
        beamWidthText(beamAt(at)),
        sightText(beamAt(at)),
      ]),
      ...RECORD_IDS.flatMap((id) => [
        recordText('width', id),
        recordText('wind', id),
        recordText('rating', id),
      ]),
      sameWindText(61),
    ];
    texts.forEach((text) => {
      expect(isFilled(text), text).toBe(true);
      expect(text).not.toMatch(/^units\./);
    });
  });
});
