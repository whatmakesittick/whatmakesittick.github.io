import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { toRadians } from '@core/math';
import type { BalanceReading, GripReading } from '../ids';
import { robotAt } from '../model';
import {
  formatClock,
  formatDegrees,
  formatFeet,
  formatGrip,
  formatKilonewtons,
  formatLead,
  formatNewtons,
  formatPercent,
  formatPlace,
  formatTurns,
} from './format';
import { feetDown, isSlipping, kneeDegrees, turnsFromFitted } from './reading';
import { TEST_LOCALE, initTestLocale } from './testing';

const { units } = TEST_LOCALE;
const STANDING_S = 20;
const BENT_DEG = 60;

function balance(leftDown: boolean, rightDown: boolean, leftShare = 0.5): BalanceReading {
  return { ...robotAt(STANDING_S, choices()).balance, leftDown, rightDown, leftShare };
}

function grip(holding: boolean, slipping: boolean): GripReading {
  return { holding, slipping, squeeze: 20, need: 21, partWeight: 21.6 };
}

function choices(kneeBend: number | null = null) {
  return { fit: 'clean', gait: 'gen2', grip: 'right', kneeBend } as const;
}

describe('humanoid robot formats', () => {
  beforeAll(() => initTestLocale());

  it('writes the clock with one decimal so every scrubber step shows', () => {
    expect(formatClock(12.4)).toBe(t('units.seconds', { value: '12.4' }));
    expect(formatClock(0)).toBe(t('units.seconds', { value: '0.0' }));
    expect(formatClock(12.4)).not.toBe(formatClock(12.5));
  });

  it('rounds degrees, newtons and percent to whole numbers', () => {
    expect(formatDegrees(33.6)).toBe(t('units.degrees', { value: '34' }));
    expect(formatNewtons(23.5)).toBe(t('units.newtons', { value: '24' }));
    expect(formatPercent(0.478)).toBe(t('units.percent', { value: '48' }));
  });

  it('puts the centre of mass ahead, behind or right above the pressure point', () => {
    expect(formatLead(0.031)).toBe(t('units.leadAhead', { value: '3' }));
    expect(formatLead(-0.012)).toBe(t('units.leadBehind', { value: '1' }));
    expect(formatLead(-0.004)).toBe(units.leadAbove);
    expect(formatLead(0.004)).toBe(units.leadAbove);
  });

  it('writes kilonewtons and screw turns with one decimal', () => {
    expect(formatKilonewtons(1450)).toBe(t('units.kilonewtons', { value: '1.5' }));
    expect(formatKilonewtons(8000)).toBe(t('units.kilonewtons', { value: '8.0' }));
    expect(formatTurns(10.64)).toBe(t('units.turns', { value: '10.6' }));
  });

  it('puts the squeeze and the slip limit in one short sentence', () => {
    expect(formatGrip(27, 18)).toBe(t('units.gripValue', { grip: '27', limit: '18' }));
    expect(formatGrip(19.8, 23.5)).toBe(t('units.gripValue', { grip: '20', limit: '24' }));
  });

  it('names every place of the part and the feet on the floor', () => {
    expect(formatPlace('hand')).toBe(units.place.hand);
    expect(formatPlace('floor')).toBe(units.place.floor);
    expect(formatFeet('left')).toBe(units.feetLeft);
    expect(formatFeet('right')).toBe(units.feetRight);
    expect(formatFeet('both')).toBe(units.feetBoth);
  });
});

describe('humanoid robot reading helpers', () => {
  it('reads the right knee in degrees and the screw turns as a distance', () => {
    const bent = robotAt(STANDING_S, choices(toRadians(BENT_DEG)));
    expect(kneeDegrees(bent)).toBeCloseTo(BENT_DEG, 6);
    expect(turnsFromFitted(bent)).toBeGreaterThan(0);
    expect(turnsFromFitted(bent)).toBeCloseTo(Math.abs(bent.knee.screwTurns), 9);
  });

  it('tells which feet are down, falling back to the loaded one', () => {
    expect(feetDown(balance(true, true))).toBe('both');
    expect(feetDown(balance(true, false))).toBe('left');
    expect(feetDown(balance(false, true))).toBe('right');
    expect(feetDown(balance(false, false, 0.7))).toBe('left');
    expect(feetDown(balance(false, false, 0.3))).toBe('right');
  });

  it('warns of a slip only while the part is in the hand', () => {
    expect(isSlipping(grip(true, true))).toBe(true);
    expect(isSlipping(grip(true, false))).toBe(false);
    expect(isSlipping(grip(false, true))).toBe(false);
  });
});
