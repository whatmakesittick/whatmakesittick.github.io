import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { isFilled } from '@core/ui/page.testkit';
import { PHASE_IDS } from './ids';
import { CYCLE, OPENING, RECORDS, speedOf, unitOf } from './model';
import { THEME } from './theme';
import {
  BASE_TIMELINE,
  createVolcanoTimeline,
  describePhase,
  describePlaybackSpeed,
  formatPhase,
  formatPlaybackSpeed,
} from './timeline';
import type { Picture } from './timeline';
import { initTestLocale } from './ui/testing';

const LIVE: Picture = OPENING;
const LAUNCHED: Picture = { ...OPENING, launchMs: 60 };
const ELSEWHERE: Picture = { ...OPENING, volcano: 'helens' };
const OTHER_WIND: Picture = { ...OPENING, preset: 'fallout', wind: 'southwest' };

describe('the timeline', () => {
  beforeAll(() => initTestLocale());

  it('is a loop with an even speed', () => {
    expect(BASE_TIMELINE).toMatchObject({
      cycle: CYCLE,
      step: 0.1,
      nudge: { fine: 0.5, coarse: 5 },
      speed: { min: 0.25, max: 3, step: 0.25 },
    });
    expect(BASE_TIMELINE.loop ?? true).toBe(true);
    [3, 33, 47, 60, 89].forEach((unit) => expect(BASE_TIMELINE.rate(2, unit)).toBe(2));
  });

  it('has four parts without a gap, each with a name and a chip', () => {
    const { phases } = BASE_TIMELINE;
    expect(phases.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    expect(phases.map(({ start }) => start)).toEqual([0, 32, 48, 88]);
    expect(phases.map(({ end }) => end)).toEqual([32, 48, 88, CYCLE]);
    phases.forEach(({ id, labelKey, jumpLabelKey, tone }) => {
      expect(t(labelKey)).not.toBe(labelKey);
      expect(t(jumpLabelKey)).not.toBe(jumpLabelKey);
      expect(tone).toBe(THEME.phase[id as keyof typeof THEME.phase]);
    });
  });

  it('counts the quiet days in days and the rest in minutes', () => {
    expect(formatPhase(0)).toBe('24 January');
    expect(formatPhase(31.9)).toBe('14 February');
    expect(formatPhase(32.5)).toBe('14 February, 13:06');
    expect(formatPhase(unitOf('southTop'))).toBe('15 February, 15:51');
    expect(formatPhase(CYCLE)).toBe('16 February, 03:00');
  });

  it('says what happens at every moment', () => {
    for (let unit = 0; unit <= CYCLE; unit += 0.5) {
      expect(isFilled(describePhase(unit)), String(unit)).toBe(true);
    }
    expect(describePhase(60)).toContain(t('timeline.detail.fountain'));
  });

  it('names what the picture shows when it is not 15 February', () => {
    const launched = (metres: number) => ({ ...OPENING, launchMs: speedOf(metres) });
    const names: readonly (readonly [Picture, string])[] = [
      [LAUNCHED, 'timeline.trial'],
      [launched(RECORDS.episode43), 'timeline.record.episode43'],
      [launched(RECORDS.iki1959), 'timeline.record.iki1959'],
      [ELSEWHERE, 'controls.volcanoOptions.helens'],
      [{ ...OPENING, volcano: 'pinatubo' }, 'controls.volcanoOptions.pinatubo'],
    ];
    names.forEach(([picture, key]) => {
      expect(t(key)).not.toBe(key);
      expect(formatPhase(60, picture)).toBe(t(key));
      expect(describePhase(60, picture)).toBe(t(key));
    });
  });

  it('still tells what happens under the other wind, which only one chapter has', () => {
    const wind = t('timeline.otherWind');
    expect(formatPhase(60, OTHER_WIND)).toBe(wind);
    expect(describePhase(60, OTHER_WIND)).toBe(
      t('timeline.describe', { time: wind, detail: t('timeline.detail.fountain') }),
    );
    expect(formatPhase(60, { ...OTHER_WIND, preset: 'height' })).toBe(formatPhase(60));
  });

  it('writes its texts again when the picture changes, but not for each step of a trial', () => {
    let picture = LIVE;
    const timeline = createVolcanoTimeline(() => picture);
    const inputs = [LIVE, LAUNCHED, { ...LAUNCHED, launchMs: 61 }, ELSEWHERE].map((next) => {
      picture = next;
      return String(timeline.formatInputs?.());
    });
    expect(new Set(inputs).size).toBe(3);
    expect(inputs[1]).toBe(inputs[2]);
    expect(timeline.formatPhase(60)).toBe(t('controls.volcanoOptions.helens'));
  });

  it('says the speed', () => {
    expect(formatPlaybackSpeed(0.5)).toBe(t('timeline.speedValue', { factor: '0.5' }));
    expect(describePlaybackSpeed(2)).toBe(t('timeline.speedDescribe', { factor: '2' }));
  });
});
