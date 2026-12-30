import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { RUN_KINDS } from './ids';
import type { Run } from './ids';
import { CYCLE, FLIGHT, KEPT, REAL_PASS, aimedRun } from './model';
import { THEME } from './theme';
import {
  BASE_TIMELINE,
  createArtemisTimeline,
  describePhase,
  describePlaybackSpeed,
  formatPhase,
  formatPlaybackSpeed,
} from './timeline';
import { initTestLocale } from './ui/testing';

const RUNS: Readonly<Record<Run['kind'], Run>> = {
  flight: FLIGHT,
  kept: KEPT,
  aimed: aimedRun(5545),
};

describe('the timeline', () => {
  beforeAll(() => initTestLocale());

  it('plays one flight and stops', () => {
    expect(BASE_TIMELINE).toMatchObject({
      cycle: CYCLE,
      loop: false,
      step: 0.1,
      nudge: { fine: 1, coarse: 5 },
      speed: { min: 0.25, max: 4, step: 0.25 },
    });
    expect(BASE_TIMELINE.phases[1]).toEqual({
      id: 'boost',
      start: 12,
      end: 30,
      labelKey: 'timeline.phase.boost',
      jumpLabelKey: 'timeline.jump.boost',
      tone: THEME.phase.boost,
    });
  });

  it('covers the whole scrubber in every run, with a chip for each phase', () => {
    let run = FLIGHT;
    const timeline = createArtemisTimeline(() => run);
    RUN_KINDS.forEach((kind) => {
      run = RUNS[kind];
      const { phases } = timeline;
      expect(timeline.phases).toBe(phases);
      expect(phases[0].start).toBe(0);
      expect(phases.at(-1)?.end).toBe(CYCLE);
      phases.slice(1).forEach(({ start }, index) => expect(start).toBe(phases[index].end));
      phases.forEach(({ labelKey, jumpLabelKey }) => {
        expect(t(labelKey)).not.toBe(labelKey);
        expect(t(jumpLabelKey)).not.toBe(jumpLabelKey);
      });
      expect(timeline.formatInputs?.()).toEqual([kind, run.pass]);
    });
  });

  it('lets the fall go by faster', () => {
    const timeline = createArtemisTimeline(() => KEPT);
    expect(timeline.rate(1, 40)).toBe(1);
    expect(timeline.rate(0.5, 60)).toBe(2.5);
    expect(BASE_TIMELINE.rate(2, 60)).toBe(2);
    expect(BASE_TIMELINE.rate(2)).toBe(2);
  });

  it('takes its time while the Earth sinks behind the Moon', () => {
    const sinking = [70, 70.7, 71.3];
    expect(sinking.map((unit) => BASE_TIMELINE.rate(1, unit))).toEqual([0.5, 0.5, 0.5]);
    expect([69.9, 71.5].map((unit) => BASE_TIMELINE.rate(1, unit))).toEqual([1, 1]);
    const kept = createArtemisTimeline(() => KEPT);
    expect(kept.rate(1, 70)).toBe(5);
  });

  it('says the time of the run that is on', () => {
    expect(formatPhase(7, FLIGHT)).toBe('2 h 19 min to liftoff');
    expect(formatPhase(30, FLIGHT)).toBe('2 min 9 s');
    expect(formatPhase(72, FLIGHT)).toBe('5 d 0 h');
    expect(formatPhase(CYCLE, KEPT)).toBe('10 min 14 s');
    expect(formatPhase(CYCLE, aimedRun(5545))).not.toBe(formatPhase(CYCLE, FLIGHT));
  });

  it('describes the moment and the speed for screen readers', () => {
    expect(describePhase(30, FLIGHT)).toBe(`2 min 9 s: ${t('timeline.detail.climb')}`);
    expect(describePhase(60, KEPT)).toContain(t('timeline.detail.fall'));
    expect(formatPlaybackSpeed(0.5)).toBe('0.5×');
    expect(describePlaybackSpeed(2)).toBe('2 times the normal playback speed');
    expect(BASE_TIMELINE.formatInputs?.()).toEqual(['flight', REAL_PASS]);
  });
});
