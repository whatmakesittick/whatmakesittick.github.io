import { describe, expect, it } from 'vitest';
import { PART_IDS, PRESET_IDS } from '../ids';
import { CYCLE_SECONDS } from '../model';
import { PRESETS } from './presets';

describe('presets', () => {
  it('covers every chapter and starts inside the flight', () => {
    expect(Object.keys(PRESETS)).toEqual([...PRESET_IDS]);
    PRESET_IDS.forEach((id) => {
      expect(PRESETS[id].startAt).toBeGreaterThanOrEqual(0);
      expect(PRESETS[id].startAt).toBeLessThan(CYCLE_SECONDS);
    });
  });

  it('labels and highlights only known parts', () => {
    PRESET_IDS.forEach((id) => {
      [...PRESETS[id].labels, ...PRESETS[id].highlight].forEach((part) =>
        expect(PART_IDS).toContain(part),
      );
    });
  });

  it('stops a motor only in the failure chapter', () => {
    PRESET_IDS.forEach((id) =>
      expect(PRESETS[id].motors).toBe(id === 'failure' ? 'oneOut' : 'all'),
    );
  });
});
