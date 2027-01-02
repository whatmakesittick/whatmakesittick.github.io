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

const of = (unit: string, value: string) => t(`units.${unit}`, { value });

function along({ min, max, step }: Range, read: (value: number) => readonly string[]): string[] {
  const texts: string[] = [];
  for (let value = min; value <= max; value += step) texts.push(...read(value));
  return texts;
}

describe('the texts of the readouts', () => {
  beforeAll(() => initTestLocale());

  it('rounds to what is known', () => {
    expect(windText(61.9)).toBe(of('aboutKmh', '220'));
    expect(widthText(157)).toBe(of('aboutMetres', '155'));
    expect(widthText(0)).toBe(t('units.none'));
    expect(shearText(30)).toBe(t('units.shear', { speed: '30', kmh: '110' }));
    expect(gustText(100)).toBe(of('kmh', '100'));
    expect(ringText(1000)).toBe(of('fromCentre', '1,000'));
    expect(spreadText(7.5)).toBe(of('degrees', '7.5'));
    expect(baseText(8)).toBe(of('aboutMetres', '1,000'));
    expect(distanceText(65)).toBe(of('kilometres', '65'));
  });

  it('counts a turn in minutes, and in seconds when it gets short', () => {
    expect(turnText(ringAt(1000))).toBe(of('aboutMinutes', '7'));
    expect(turnText({ ...ringAt(1000), turnSeconds: 89 })).toBe(of('aboutSeconds', '89'));
  });

  it('changes to kilometres from a thousand metres on', () => {
    expect([beamHeightText(beamAt(65)), beamWidthText(beamAt(65))]).toEqual([
      of('aboutMetres', '820'),
      of('aboutKilometres', '1.0'),
    ]);
  });

  it('says where the funnel ends', () => {
    const body = 1;
    expect(tipText({ tipM: -180, body })).toBe(t('units.funnel.ground'));
    expect(tipText({ tipM: 700, body: 0.1 })).toBe(t('units.none'));
    const hangs = tipText({ tipM: 640, body });
    expect(hangs).toBe(t('units.funnel.hangs', { value: hangs.replace(/\D/g, '') }));
  });

  it('names a step only from the first step of the scale on', () => {
    expect([stepText(100), damageText(100), pushText(100)]).toEqual([
      t('units.step.none'),
      t('units.damage.d0'),
      of('push', '50'),
    ]);
    expect(stepText(GUST_RANGE.max)).toBe(t('units.step.ef', { step: '5' }));
  });

  it('counts the height of the ride in steps that the eye can follow', () => {
    expect([1.7, 43, 517, 2310].map(rideHeightText)).toEqual(
      [
        of('aboutMetres', '2'),
        of('aboutMetres', '45'),
        of('aboutMetres', '520'),
        of('aboutKilometres', '2.3'),
      ].map((value) => t('ride.height', { value })),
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
      ...along(SPREAD_RANGE, (at) => [spreadText(at), baseText(at)]),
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
