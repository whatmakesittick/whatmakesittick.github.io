import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { isFilled } from '@core/ui/page.testkit';
import { PHASE_IDS } from './ids';
import type { TornadoInputs } from './ids';
import { OPENING, shownOf } from './model/assemblyState';
import { CYCLE, PHASE_SPANS, unitOf } from './model/clock';
import { THEME } from './theme';
import {
  BASE_TIMELINE,
  createTornadoTimeline,
  describePhase,
  describePlaybackSpeed,
  formatPhase,
  formatPlaybackSpeed,
} from './timeline';
import { initTestLocale } from './ui/testing';

const OTHERS: readonly TornadoInputs[] = [
  { ...OPENING, shearMs: 8 },
  { ...OPENING, preset: 'spin', ringM: 300 },
  { ...OPENING, preset: 'funnel', spreadC: 14 },
  { ...OPENING, preset: 'funnel', spreadC: 5 },
  { ...OPENING, preset: 'inside', swirl: 90 },
  { ...OPENING, preset: 'inside', stand: 'compare', record: 'elReno' },
  { ...OPENING, preset: 'house', gustKmh: 250 },
];

describe('the timeline', () => {
  beforeAll(() => initTestLocale());

  it('runs once, with an even speed', () => {
    expect(BASE_TIMELINE).toMatchObject({
      cycle: CYCLE,
      loop: false,
      step: 0.1,
      nudge: { fine: 0.5, coarse: 5 },
      speed: { min: 0.25, max: 3, step: 0.25 },
    });
    [3, 33, 60, 99].forEach((unit) => expect(BASE_TIMELINE.rate(2, unit)).toBe(2));
  });

  it('has five parts without a gap, each with a name and a chip', () => {
    const { phases } = BASE_TIMELINE;
    expect(phases.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    expect(phases[0].start).toBe(0);
    expect(phases.at(-1)?.end).toBe(CYCLE);
    phases.slice(1).forEach(({ start }, index) => expect(start).toBe(phases[index].end));
    phases.forEach(({ id, labelKey, jumpLabelKey, tone }) => {
      expect(t(labelKey)).not.toBe(labelKey);
      expect(t(jumpLabelKey)).not.toBe(jumpLabelKey);
      expect(tone).toBe(THEME.phase[id as keyof typeof THEME.phase]);
    });
  });

  it('gives the local time of that afternoon', () => {
    expect(formatPhase(0)).toBe('15:30');
    expect(formatPhase(unitOf('cone'))).toBe('16:11');
  });

  it('says what happens at every moment', () => {
    for (let unit = 0; unit <= CYCLE; unit += 0.5) {
      expect(isFilled(describePhase(unit)), String(unit)).toBe(true);
    }
    expect(describePhase(PHASE_SPANS.rope[0] + 1)).toContain(t('timeline.detail.rope'));
  });

  it('names what the picture shows when it is not that day', () => {
    const shown = OTHERS.map(shownOf);
    expect(new Set(shown).size).toBe(OTHERS.length);
    OTHERS.forEach((picture, index) => {
      const key = `shown.${shown[index]}`;
      expect(t(key)).not.toBe(key);
      const text = shown[index] === 'ring' ? `16:16 · ${t(key)}` : t(key);
      expect(formatPhase(60, picture)).toBe(text);
      expect(describePhase(60, picture)).toBe(text);
    });
  });

  it('writes its texts again when the picture changes, but not for each step of a slider', () => {
    let picture = OPENING;
    const timeline = createTornadoTimeline(() => picture);
    const inputs = [OPENING, { ...OPENING, shearMs: 8 }, { ...OPENING, shearMs: 9 }].map((next) => {
      picture = next;
      return String(timeline.formatInputs?.());
    });
    expect(inputs[0]).not.toBe(inputs[1]);
    expect(inputs[1]).toBe(inputs[2]);
    expect(timeline.formatPhase(60)).toBe(t('shown.otherStorm'));
  });

  it('says the speed', () => {
    expect(formatPlaybackSpeed(0.5)).toBe(t('timeline.speedValue', { factor: '0.5' }));
    expect(describePlaybackSpeed(2)).toBe(t('timeline.speedDescribe', { factor: '2' }));
  });
});
