import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { PHASE_IDS, RACE_IDS, STAGE_IDS } from './ids';
import { PHASES, STAGES } from './model/clock';
import { raceTimes } from './model/race';
import type { ClockSource } from './state/derived';
import { THEME } from './theme';
import {
  BASE_TIMELINE,
  DEFAULT_CLOCK,
  createStarlinkTimeline,
  describePhase,
  describeSpeed,
  formatPhase,
} from './timeline';
import { initTestLocale } from './ui/testing';

const NEAR: ClockSource = { ...DEFAULT_CLOCK, route: 'near' };
const RACE: ClockSource = { ...DEFAULT_CLOCK, race: 'long' };
const LIFE: ClockSource = { ...DEFAULT_CLOCK, preset: 'life' };

describe('starlink timeline', () => {
  beforeAll(() => initTestLocale());

  it('loops over six toned phases', () => {
    expect(BASE_TIMELINE).toMatchObject({
      cycle: 100,
      loop: true,
      step: 0.1,
      nudge: { fine: 1, coarse: 5 },
      speed: { min: 0.25, max: 4, step: 0.25 },
    });
    expect(BASE_TIMELINE.phases.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    expect(BASE_TIMELINE.phases[2]).toEqual({
      ...PHASES.space,
      id: 'space',
      labelKey: 'timeline.phase.space',
      jumpLabelKey: 'timeline.jump.space',
      tone: THEME.phase.space,
    });
  });

  it('follows the run that is on', () => {
    let clock = DEFAULT_CLOCK;
    const timeline = createStarlinkTimeline(() => clock);
    expect(timeline.formatInputs?.()).toEqual(['message', 'ocean', 0, null]);
    clock = RACE;
    expect(timeline.phases).toEqual([
      {
        id: 'race',
        start: 0,
        end: 100,
        labelKey: 'timeline.phase.race',
        jumpLabelKey: '',
        tone: THEME.phase.space,
      },
    ]);
    expect(timeline.formatInputs?.()).toEqual(['race', 'ocean', 0, 'long']);
    clock = LIFE;
    expect(timeline.phases.map(({ id, tone }) => [id, tone])).toEqual(
      STAGE_IDS.map((id) => [id, THEME.stage[id]]),
    );
    clock = { ...LIFE, trip: true };
    expect(timeline.phases).toBe(BASE_TIMELINE.phases);
  });

  it('gives the rate of the phase it is in', () => {
    const timeline = createStarlinkTimeline(() => NEAR);
    expect(BASE_TIMELINE.rate(1)).toBeCloseTo((2.5 * 15) / 7.5);
    expect(BASE_TIMELINE.rate(2, 5)).toBeCloseTo((2 * 2.5 * 15) / 7.5);
    expect(timeline.rate(1, 25)).toBeCloseTo((2.5 * 14.5) / 0.5, 0);
  });

  it.each([
    [0, '0.0'],
    [15, '7.5'],
    [41, '20.6'],
    [99.9, '50.0'],
  ])('counts the milliseconds of the message at %s', (phase, value) => {
    expect(formatPhase(phase, DEFAULT_CLOCK)).toBe(t('units.ms', { value }));
  });

  it('lets the clock of a race stop when the slower one is there', () => {
    RACE_IDS.forEach((race) => {
      const value = raceTimes(race).finishMs.toFixed(1);
      expect(formatPhase(99.9, { ...DEFAULT_CLOCK, race })).toBe(t('units.ms', { value }));
    });
    expect(formatPhase(0, RACE)).toBe(t('units.ms', { value: '0.0' }));
  });

  it('describes each run in words', () => {
    PHASE_IDS.forEach((id) =>
      expect(describePhase(PHASES[id].start, DEFAULT_CLOCK)).toContain(t(`timeline.detail.${id}`)),
    );
    expect(describePhase(50, RACE)).toContain(t('timeline.detail.race'));
    STAGE_IDS.forEach((id) => {
      expect(describePhase(STAGES[id].still, LIFE)).toBe(t(`timeline.detail.${id}`));
      expect(formatPhase(STAGES[id].still, LIFE)).toBe(t(`units.age.${id}`));
    });
  });

  it('says how much slower than real it plays', () => {
    expect(BASE_TIMELINE.speed.format(0.5)).toBe(t('timeline.speedValue', { factor: '0.5' }));
    const slower = (value: string) => t('timeline.speedDescribe', { slower: value });
    expect([0.25, 0.75, 1, 4].map((speed) => describeSpeed(speed, DEFAULT_CLOCK))).toEqual(
      ['1,600', '530', '400', '100'].map(slower),
    );
    expect(describeSpeed(1, RACE)).toBe(slower('400'));
    expect(describeSpeed(1, LIFE)).toBe(t('timeline.speedValue', { factor: '1' }));
  });
});
