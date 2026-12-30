import { describe, expect, it } from 'vitest';
import { PRESET_IDS } from '../ids';
import { CYCLE, REAL_PASS } from '../model';
import { PRESETS } from './presets';
import { createArtemisStore } from './store';
import { viewOf } from './derived';

describe('the presets', () => {
  it('start each chapter where its story starts, with the flight as it was', () => {
    expect(PRESET_IDS.map((id) => PRESETS[id].startAt)).toEqual([8, 12, 30, 28, 60, 81.5]);
    expect(PRESET_IDS.map((id) => PRESETS[id].speed)).toEqual([1, 1, 0.5, 0.5, 1, 1]);
    PRESET_IDS.forEach((id) => {
      const { setup, startAt, highlight, labels } = PRESETS[id];
      expect(setup).toMatchObject({
        seal: 'one',
        engine: null,
        staging: 'drop',
        pass: REAL_PASS,
        framing: 'beside',
        detail: false,
      });
      expect(startAt).toBeLessThan(CYCLE);
      expect(highlight).toEqual([]);
      expect(labels.length).toBeGreaterThan(0);
    });
  });

  it('cut the rocket open where the chapter looks inside', () => {
    expect(PRESET_IDS.filter((id) => PRESETS[id].setup.look === 'cut')).toEqual([
      'boosters',
      'core',
    ]);
    expect(PRESET_IDS.filter((id) => PRESETS[id].view.gone)).toEqual(['keep']);
    expect(PRESET_IDS.filter((id) => PRESETS[id].view.path)).toEqual(['keep', 'moon', 'home']);
  });

  it('name the view of the chapter, which the last one reaches when the module has gone', () => {
    PRESET_IDS.forEach((id) => {
      const store = createArtemisStore();
      store.getState().applyPreset(id);
      if (id === 'home') store.getState().setPhase(84);
      expect(viewOf(store.getState())).toBe(PRESETS[id].camera);
    });
  });
});
