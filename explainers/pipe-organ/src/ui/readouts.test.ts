import { beforeAll, describe, expect, it } from 'vitest';
import { STOP_IDS } from '../ids';
import { createPipeOrganStore } from '../state';
import type { PipeOrganStoreState } from '../state';
import { PIPE_ORGAN_READOUTS } from './readouts';
import { initTestLocale } from './testing';

function values(overrides: Partial<PipeOrganStoreState>): string[] {
  const state = createPipeOrganStore(overrides).getState();
  return PIPE_ORGAN_READOUTS.map((row) => row.value(state));
}

describe('gauge rows', () => {
  beforeAll(() => initTestLocale());

  it('lists the four rows in order', () => {
    expect(PIPE_ORGAN_READOUTS.map((row) => row.id)).toEqual(['note', 'pressure', 'pipes', 'tone']);
  });

  it('shows the note, the wind and a silent organ at the start', () => {
    expect(values({ phase: 0 })).toEqual(['C3, 131 Hz', '70 mm', '0', '0 %']);
  });

  it('counts the pipes and the tone while the key is held', () => {
    expect(values({ phase: 700 }).slice(2)).toEqual(['1', '100 %']);
    expect(values({ phase: 700, stops: STOP_IDS }).slice(2)).toEqual(['8', '100 %']);
  });

  it('counts a pipe for as long as its tone is heard dying', () => {
    for (let phase = 0; phase < 1000; phase += 5) {
      const [pipes, tone] = values({ phase }).slice(2);
      if (pipes === '0') expect(tone, String(phase)).toBe('0 %');
    }
    expect(values({ phase: 900 })[2]).toBe('1');
  });

  it('reads no wind and no pipes with the blower off', () => {
    expect(values({ phase: 700, blower: false }).slice(1)).toEqual(['0 mm', '0', '0 %']);
  });

  it('keeps the meter between empty and full', () => {
    const meter = PIPE_ORGAN_READOUTS[3].meter;
    for (let phase = 0; phase < 1000; phase += 20) {
      const share = meter?.share(createPipeOrganStore({ phase }).getState()) ?? 0;
      expect(share).toBeGreaterThanOrEqual(0);
      expect(share).toBeLessThanOrEqual(1);
    }
  });
});
