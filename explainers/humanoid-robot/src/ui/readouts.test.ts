import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { toDegrees } from '@core/math';
import { isFilled } from '@core/ui/page.testkit';
import { FIT_KEYS, MOMENTS, robotAt } from '../model';
import { createHumanoidRobotStore } from '../state';
import type { HumanoidRobotStoreState } from '../state';
import { THEME } from '../theme';
import { NEUTRAL_TONE, ROBOT_READOUTS, SLIPPING_TONE } from './readouts';
import { TEST_LOCALE, initTestLocale } from './testing';

const { units } = TEST_LOCALE;
const SAMPLE_PHASES = [0, 0.35, 1.05, 2.1, 5, 9.9, 11.4, 12, 13.4, 14.2, 15.6, 16.4, 19, 22.25, 30];
const SHORT_VALUE = 14;
const SHORT_ROWS = ['clock', 'knee', 'kneePush', 'weight'];
const SLIPPING_S = 11.4;
const NEWTONS_PER_KILONEWTON = 1000;
const PERCENT = 100;
const WORDS_READOUT = 'part';
const RIGHT_CHOICES = { fit: 'clean', gait: 'gen2', grip: 'right', kneeBend: null } as const;

function stateAt(
  phase: number,
  choices: Partial<HumanoidRobotStoreState> = {},
): HumanoidRobotStoreState {
  return { ...createHumanoidRobotStore().getState(), phase, ...choices };
}

function rowsAt(phase: number, choices: Partial<HumanoidRobotStoreState> = {}) {
  const state = stateAt(phase, choices);
  return Object.fromEntries(ROBOT_READOUTS.map((row) => [row.id, row.value(state)]));
}

function row(id: string) {
  const found = ROBOT_READOUTS.find((readout) => readout.id === id);
  if (!found) throw new Error(`No readout ${id}`);
  return found;
}

describe('humanoid robot gauge', () => {
  beforeAll(() => initTestLocale());

  it('shows the clock, the knee, its push, the weight, the grip and the part', () => {
    expect(ROBOT_READOUTS.map(({ id }) => id)).toEqual([
      'clock',
      'knee',
      'kneePush',
      'weight',
      'grip',
      'part',
    ]);
    ROBOT_READOUTS.forEach(({ id, labelKey, numeric }) => {
      expect(typeof t(labelKey)).toBe('string');
      expect(numeric).toBe(id !== WORDS_READOUT);
    });
  });

  it('changes the clock with every scrubber step', () => {
    const steps = [10, 10.1, 10.2, 10.3].map((phase) => rowsAt(phase).clock);
    expect(new Set(steps).size).toBe(steps.length);
    expect(rowsAt(12.4).clock).toBe(t('units.seconds', { value: '12.4' }));
  });

  it('fills every row along the run and keeps the numbers short', () => {
    const samples = SAMPLE_PHASES.map((phase) => rowsAt(phase));
    ['clock', 'knee', 'weight', 'part'].forEach((id) =>
      expect(new Set(samples.map((rows) => rows[id])).size, id).toBeGreaterThan(2),
    );
    samples.forEach((rows) => {
      Object.values(rows).forEach((text) => expect(isFilled(text)).toBe(true));
      SHORT_ROWS.forEach((id) => expect(rows[id].length, id).toBeLessThan(SHORT_VALUE));
    });
  });

  it('reads the knee angle and its push from the model', () => {
    const reading = robotAt(MOMENTS.crouched, RIGHT_CHOICES);
    const kneeDegrees = Math.round(toDegrees(reading.knee.angle));
    const kilonewtons = (reading.knee.pushLinkage / NEWTONS_PER_KILONEWTON).toFixed(1);
    expect(rowsAt(MOMENTS.crouched)).toMatchObject({
      knee: t('units.degrees', { value: String(kneeDegrees) }),
      kneePush: t('units.kilonewtons', { value: kilonewtons }),
    });
  });

  it("reads the new robot's knee and its screw turns while it wakes", () => {
    const { unfinished } = robotAt(MOMENTS.kneeFlex, RIGHT_CHOICES);
    expect(rowsAt(MOMENTS.kneeFlex)).toMatchObject({
      knee: t('units.degrees', { value: String(Math.round(toDegrees(unfinished.knee.angle))) }),
      kneePush: t('units.turns', { value: Math.abs(unfinished.knee.screwTurns).toFixed(1) }),
    });
    const standing = robotAt(MOMENTS.kneeFlex, { ...RIGHT_CHOICES, grip: 'light' });
    expect(rowsAt(MOMENTS.kneeFlex, { grip: 'light' }).knee).toBe(
      t('units.degrees', { value: String(Math.round(toDegrees(standing.knee.angle))) }),
    );
  });

  it('follows the part from the hand into the knee', () => {
    expect(rowsAt(MOMENTS.firstStep).part).toBe(units.place.hand);
    expect(rowsAt(MOMENTS.upperSeated).part).toBe(units.place.path);
    expect(rowsAt(MOMENTS.kneeFlex).part).toBe(units.place.fitted);
    expect(rowsAt(MOMENTS.kneeFlex, { grip: 'light' }).part).toBe(units.place.floor);
  });

  it('gives the squeeze and its limit while held and an empty hand after', () => {
    expect(rowsAt(MOMENTS.firstStep).grip).toBe(t('units.gripValue', { grip: '27', limit: '18' }));
    expect(rowsAt(MOMENTS.kneeFlex).grip).toBe(units.emptyHand);
  });

  it('warns while a light grip slips on the lift', () => {
    const tone = row('grip').tone;
    expect(tone?.(stateAt(SLIPPING_S, { grip: 'light' }))).toBe(SLIPPING_TONE);
    expect(tone?.(stateAt(SLIPPING_S))).toBe(NEUTRAL_TONE);
    expect(tone?.(stateAt(FIT_KEYS.liftSlip + 1, { grip: 'light' }))).toBe(NEUTRAL_TONE);
    expect(rowsAt(SLIPPING_S, { grip: 'light' }).grip).toBe(
      t('units.gripValue', { grip: '20', limit: '21' }),
    );
  });

  it('fills the weight meter with the share on the left foot', () => {
    const meter = row('weight').meter;
    expect(meter?.fill).toBe(THEME.weight);
    const state = stateAt(MOMENTS.kneeFlex);
    const { leftShare } = robotAt(state.phase, RIGHT_CHOICES).balance;
    expect(meter?.share(state)).toBeCloseTo(leftShare, 9);
    expect(rowsAt(MOMENTS.kneeFlex).weight).toBe(
      t('units.percent', { value: String(Math.round(leftShare * PERCENT)) }),
    );
  });
});
