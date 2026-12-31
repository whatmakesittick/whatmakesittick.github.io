import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { PIECE_KIND_IDS } from '../ids';
import type { PieceReading } from '../ids';
import { frothAtDepth, minutesOfDay, pieceAt } from '../model';
import {
  airText,
  bubblesText,
  dayOutput,
  densityText,
  depthText,
  fallsText,
  frothText,
  hasOutput,
  heightText,
  landsText,
  launchText,
  outputText,
  pieceText,
  pressureText,
  rimText,
  sizeText,
  tiltOfText,
  tiltText,
  towersText,
} from './format';
import { initTestLocale } from './testing';

const PIECE: PieceReading = {
  kind: 'cinder',
  sizeM: 0.025,
  speedMs: 10,
  landsM: 0,
  seconds: 0,
  onBlock: true,
};
const about = (key: string, value: string) => t(`units.${key}`, { value });

describe('the texts of the ground', () => {
  beforeAll(() => initTestLocale());

  it('give the tilt a sign, a real minus and never a minus nothing', () => {
    expect([30.6, 0.4, -0.4, -2.4].map(tiltText)).toEqual(
      ['+31', '0', '0', '−2'].map((value) => about('tilt', value)),
    );
    expect(tiltOfText(12.2)).toBe(t('units.tiltOf', { value: '12', level: '31' }));
  });

  it('write the rise of the rim in tenths, and nothing as a plain zero', () => {
    expect([4.46, 0.96, 0.04, -0.04, -0.36].map(rimText)).toEqual(
      ['4.5', '1.0', '0', '0', '−0.4'].map((value) => about('centimetres', value)),
    );
  });

  it('count the days until the fountain starts', () => {
    expect(dayOutput(minutesOfDay(5))).toBe(t('units.day', { day: '5', date: '29 January' }));
    expect(dayOutput(0)).toBe(t('units.day', { day: '22', date: '15 February' }));
    expect(dayOutput(1)).toBe(t('units.dayOver'));
  });
});

describe('the texts of the magma', () => {
  beforeAll(() => initTestLocale());

  it('round the depth to steps that fit it', () => {
    expect([1500, 404, 322, 2].map(depthText)).toEqual([
      about('depth', '1,500'),
      about('depth', '400'),
      about('depth', '320'),
      t('units.atVent'),
    ]);
  });

  it('describe the magma from the reservoir to the vent', () => {
    const [deep, froth, vent] = [1500, 330, 0].map(frothAtDepth);
    expect([deep, froth, vent].map(frothText)).toEqual([
      t('units.froth.melt'),
      t('units.froth.bubbles'),
      t('units.froth.torn'),
    ]);
    expect(pressureText(deep)).toBe(about('pressure', '320'));
    expect(pressureText(vent)).toBe(t('units.airPressure'));
    expect(bubblesText(deep)).toBe(about('percent', '0'));
    expect(densityText(deep)).toBe(about('density', '2,700'));
  });
});

describe('the texts of the fountain', () => {
  beforeAll(() => initTestLocale());

  it('compare it with the tower', () => {
    expect(heightText(395.2)).toBe(about('metres', '395'));
    expect(launchText(88.03, 395)).toBe(t('units.launch', { speed: '88', kmh: '317' }));
    expect(towersText(395)).toBe(about('towers', '1.2'));
    expect(airText(88.03, 395)).toBe(about('seconds', '18'));
  });

  it('say that there is none', () => {
    expect([heightText(3), launchText(5, 3)]).toEqual([
      t('units.noFountain'),
      t('units.noFountain'),
    ]);
    expect([towersText(3), airText(5, 3)]).toEqual([t('units.none'), t('units.none')]);
  });

  it('round the lava per second to tens', () => {
    expect(outputText(777)).toBe(about('perSecond', '780'));
    expect([4, 6].map(hasOutput)).toEqual([false, true]);
  });
});

describe('the texts of a falling piece', () => {
  beforeAll(() => initTestLocale());

  it('name it and give its size', () => {
    PIECE_KIND_IDS.forEach((kind) =>
      expect(pieceText({ ...PIECE, kind })).toBe(t(`units.piece.${kind}`)),
    );
    expect(sizeText(PIECE)).toBe(about('size.centimetres', '2.5'));
    expect(sizeText(pieceAt(100, 'trade'))).toBe(about('size.thin', '0.08'));
  });

  it('give the way in metres, then in tenths, then in whole kilometres', () => {
    expect(
      [172, 994, 996, 9940, 9960, 34_200].map((landsM) => landsText({ ...PIECE, landsM })),
    ).toEqual([
      about('lands.metres', '170'),
      about('lands.metres', '990'),
      about('lands.kilometres', '1.0'),
      about('lands.kilometres', '9.9'),
      about('lands.kilometres', '10'),
      about('lands.kilometres', '34'),
    ]);
  });

  it('give the time in minutes', () => {
    expect([59, 61, 5100].map((seconds) => fallsText({ ...PIECE, seconds }))).toEqual([
      t('units.underMinute'),
      about('minutes', '1'),
      about('minutes', '85'),
    ]);
  });
});
