import { initI18n } from '@core/i18n';
import { beforeAll, describe, expect, it } from 'vitest';
import { PHASE_IDS } from './ids';
import { PHASE_RANGES } from './model';
import { PHASE_TONES } from './theme';
import { TUNNEL_TIMELINE, describePhase, formatPhase, formatSpeed } from './timeline';

const DETAIL = {
  push: 'the head cuts and the jacks push',
  build: 'a ring is built',
  climb: 'climbing to the bank',
  lastMetres: 'the last metres',
  breakthrough: 'breaking through',
  intoShaft: 'sliding into the shaft',
};

const LOCALE = {
  timeline: {
    value: '{{distance}} to the shaft',
    inShaft: '{{distance}} into the shaft',
    during: '{{distance}} to the shaft, {{phase}}',
    duringInShaft: '{{distance}} into the shaft, {{phase}}',
    speedValue: '{{factor}}x',
    detail: DETAIL,
  },
  units: {
    metres: '{{value}} m',
    metresFine: '{{value}} m',
    kilometres: '{{value}} km',
  },
};

describe('tunnel boring machine timeline', () => {
  beforeAll(() => initI18n({ en: () => Promise.resolve(LOCALE) }));

  it('runs once over 170 s in six toned phases at the chosen speed', () => {
    expect(TUNNEL_TIMELINE).toMatchObject({
      cycle: 170,
      loop: false,
      step: 0.1,
      nudge: { fine: 0.5, coarse: 5 },
      speed: { min: 0.25, max: 2, step: 0.25 },
    });
    expect(TUNNEL_TIMELINE.phases.map((phase) => phase.id)).toEqual([...PHASE_IDS]);
    expect(TUNNEL_TIMELINE.phases[3]).toMatchObject({
      start: PHASE_RANGES.lastMetres[0],
      end: PHASE_RANGES.lastMetres[1],
      labelKey: 'timeline.phase.lastMetres',
      jumpLabelKey: 'timeline.jump.lastMetres',
      tone: PHASE_TONES.lastMetres,
    });
    expect(TUNNEL_TIMELINE.rate(1.5)).toBe(1.5);
    expect(formatSpeed(0.25)).toBe('0.25x');
  });

  it('reads the distance to the shaft, then the distance into it', () => {
    expect(formatPhase(0)).toBe('6.0 km to the shaft');
    expect(formatPhase(96)).toBe('20 m to the shaft');
    expect(formatPhase(110)).toBe('1.52 m to the shaft');
    expect(formatPhase(146)).toBe('0.00 m to the shaft');
    expect(formatPhase(170)).toBe('16 m into the shaft');
  });

  it('names the phase in the scrubber text', () => {
    expect(describePhase(50)).toBe(`6.0 km to the shaft, ${DETAIL.build}`);
    expect(describePhase(120)).toContain(DETAIL.breakthrough);
    expect(describePhase(160)).toMatch(/into the shaft, sliding into the shaft$/);
  });
});
