import { beforeAll, describe, expect, it } from 'vitest';
import { createHoverboardStore } from '../state';
import type { HoverboardStoreState } from '../state';
import { HOVERBOARD_READOUTS } from './readouts';
import { TEST_LOCALE, initTestLocale, thrustText } from './testing';

const SCRUB_PHASES = [0, 2, 6.5, 13, 19.5, 37, 53.5, 61, 66];

function stateAt(phase: number, overrides: Partial<HoverboardStoreState> = {}) {
  return createHoverboardStore({ playing: false, phase, ...overrides }).getState();
}

function values(phase: number, overrides: Partial<HoverboardStoreState> = {}): string[] {
  const state = stateAt(phase, overrides);
  return HOVERBOARD_READOUTS.map((row) => row.value(state));
}

describe('gauge rows', () => {
  beforeAll(() => initTestLocale());

  it('lists the six rows in order', () => {
    expect(HOVERBOARD_READOUTS.map((row) => row.id)).toEqual([
      'thrust',
      'power',
      'battery',
      'tilt',
      'height',
      'speed',
    ]);
  });

  it('reads the hover and the cruise of the check table', () => {
    expect(values(13)).toEqual([
      thrustText(130, 300),
      '28 kW',
      '98 %, 9.2 min of hover',
      TEST_LOCALE.readouts.level,
      '3.0 m',
      '0 km/h',
    ]);
    expect(values(37)).toEqual([
      thrustText(130, 300),
      '28 kW',
      '94 %, 8.8 min of hover',
      '1.8° nose down',
      '2.0 m',
      '29 km/h',
    ]);
    expect(values(53.5)[3]).toBe('13.3° nose up');
  });

  it('changes every row with the scrubber', () => {
    HOVERBOARD_READOUTS.forEach((row, index) => {
      const seen = new Set(SCRUB_PHASES.map((phase) => values(phase)[index]));
      expect(seen.size, row.id).toBeGreaterThan(1);
    });
  });

  it('follows the rider and the stopped motor at the same phase', () => {
    expect(values(13, { riderKg: 100 })[0]).toBe(thrustText(155, 300));
    expect(values(13, { motors: 'oneOut' })[0]).toBe(thrustText(130, 270));
    expect(values(13, { motors: 'oneOut' })[1]).not.toBe(values(13)[1]);
  });

  it('keeps both meters between empty and full', () => {
    const meters = HOVERBOARD_READOUTS.flatMap((row) => (row.meter ? [row.meter] : []));
    expect(meters).toHaveLength(2);
    for (const phase of SCRUB_PHASES) {
      for (const meter of meters) {
        const share = meter.share(stateAt(phase, { riderKg: 100, motors: 'oneOut' }));
        expect(share).toBeGreaterThanOrEqual(0);
        expect(share).toBeLessThanOrEqual(1);
      }
    }
  });
});
