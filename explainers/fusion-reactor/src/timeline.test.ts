import { beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { PHASE_IDS } from './ids';
import type { EndingId } from './ids';
import { phaseTone } from './theme';
import {
  BASE_TIMELINE,
  createFusionTimeline,
  describePhase,
  formatPhase,
  formatSpeed,
} from './timeline';
import { initTestLocale } from './ui/testing';

function after(seconds: string): string {
  return t('timeline.clock', { seconds });
}

describe('fusion reactor timeline', () => {
  beforeAll(() => initTestLocale());

  it('runs once over 38 units in six toned phases', () => {
    expect(BASE_TIMELINE).toMatchObject({
      cycle: 38,
      loop: false,
      step: 0.05,
      nudge: { fine: 0.25, coarse: 1 },
      speed: { min: 0.1, max: 2, step: 0.05 },
    });
    expect(BASE_TIMELINE.phases.map(({ id }) => id)).toEqual([...PHASE_IDS]);
    expect(BASE_TIMELINE.phases[4]).toMatchObject({
      start: 21,
      end: 29,
      labelKey: 'timeline.phase.burn',
      jumpLabelKey: 'timeline.jump.burn',
      tone: phaseTone('burn'),
    });
    expect(BASE_TIMELINE.rate(0.5)).toBe(0.5);
  });

  it('counts down to first light, then counts real seconds', () => {
    expect(formatPhase(0, 'clean')).toBe(t('timeline.before', { seconds: '2.0' }));
    expect(formatPhase(5.5, 'clean')).toBe(after('0.05'));
    expect(formatPhase(21, 'clean')).toBe(after('11.0'));
    expect(formatPhase(38, 'clean')).toBe(after('31.0'));
  });

  it('reads milliseconds once a disruption starts', () => {
    expect(formatPhase(28, 'disruption')).toBe(after('18.0'));
    expect(formatPhase(29, 'disruption')).toBe(after('19.000'));
    expect(formatPhase(34, 'disruption')).toBe(after('19.021'));
    expect(formatPhase(36, 'disruption')).toBe(after('19.025'));
  });

  it('names the normal speed instead of multiplying by one', () => {
    expect(BASE_TIMELINE.speed?.describe?.(1)).toBe(t('timeline.speedNormal'));
    expect(BASE_TIMELINE.speed?.describe?.(0.5)).toBe(
      t('timeline.speedDescribe', { factor: '0.5' }),
    );
  });

  it('describes the two endings apart', () => {
    expect(describePhase(22, 'clean')).toBe(describePhase(22, 'disruption'));
    expect(describePhase(32, 'clean')).not.toBe(describePhase(32, 'disruption'));
  });

  it('follows the ending of the store', () => {
    let ending: EndingId = 'clean';
    const timeline = createFusionTimeline(() => ending);
    const clean = timeline.formatPhase(34);
    ending = 'disruption';
    expect(timeline.formatPhase(34)).not.toBe(clean);
    expect(timeline.formatInputs?.()).toEqual(['disruption']);
    expect(formatSpeed(0.25)).toContain('0.25');
  });
});
