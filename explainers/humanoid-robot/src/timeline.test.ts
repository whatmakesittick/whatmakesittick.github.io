import { initI18n } from '@core/i18n';
import { beforeAll, describe, expect, it } from 'vitest';
import { PHASE_IDS } from './ids';
import { MOMENTS, PHASES } from './model/phases';
import { phaseTone } from './theme';
import {
  HUMANOID_ROBOT_TIMELINE,
  describePhase,
  formatPhase,
  formatSpeed,
  momentAt,
} from './timeline';

const DETAIL = {
  walk: 'walking to the line',
  settle: 'settling into a crouch',
  reach: 'reaching for the bay',
  seat: 'seating the actuator',
  release: 'letting go',
  stepBack: 'stepping back',
  wake: 'the new robot wakes',
};

const LOCALE = {
  timeline: {
    value: '{{clock}} from the first step',
    clock: '{{seconds}} s',
    during: '{{clock}}, {{phase}}',
    speedValue: '{{factor}}×',
    detail: DETAIL,
  },
};

describe('humanoid robot timeline', () => {
  beforeAll(() => initI18n({ en: () => Promise.resolve(LOCALE) }));

  it('runs once over 30 s in seven toned phases at the chosen speed', () => {
    expect(HUMANOID_ROBOT_TIMELINE).toMatchObject({
      cycle: 30,
      loop: false,
      step: 0.1,
      nudge: { fine: 0.5, coarse: 2 },
      speed: { min: 0.25, max: 2, step: 0.25 },
    });
    expect(HUMANOID_ROBOT_TIMELINE.phases.map((phase) => phase.id)).toEqual([...PHASE_IDS]);
    expect(HUMANOID_ROBOT_TIMELINE.phases[3]).toMatchObject({
      start: PHASES[3].start,
      end: PHASES[3].end,
      labelKey: 'timeline.phase.seat',
      jumpLabelKey: 'timeline.jump.seat',
      tone: phaseTone('seat'),
    });
    expect(HUMANOID_ROBOT_TIMELINE.rate(0.25)).toBe(0.25);
    expect(formatSpeed(0.25)).toBe('0.25×');
  });

  it('reads the clock in real seconds with one decimal', () => {
    expect(formatPhase(0)).toBe('0.0 s from the first step');
    expect(formatPhase(12.43)).toBe('12.4 s from the first step');
    expect(formatPhase(30)).toBe('30.0 s from the first step');
  });

  it('names the phase in the scrubber text', () => {
    expect(describePhase(5)).toBe(`5.0 s, ${DETAIL.walk}`);
    expect(describePhase(14.2)).toBe(`14.2 s, ${DETAIL.seat}`);
    expect(describePhase(30)).toContain(DETAIL.wake);
  });

  it('finds the moment within a twentieth of a second', () => {
    expect(momentAt(MOMENTS.upperSeated + 0.04)).toBe('upperSeated');
    expect(momentAt(MOMENTS.awake)).toBe('awake');
    expect(momentAt(MOMENTS.kneeFlex + 0.1)).toBeUndefined();
  });
});
