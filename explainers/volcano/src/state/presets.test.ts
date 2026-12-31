import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS, PRESET_IDS } from '../ids';
import { CYCLE, OPENING, unitOf, viewOf } from '../model';
import { PRESETS } from './presets';
import { createVolcanoStore } from './store';
import { VIEW_LABELS } from './viewLabels';

const MOST_ON_A_PHONE = 3;

describe('the presets', () => {
  it('start or rest at the moment that the chapter tells of', () => {
    expect(PRESET_IDS.map((id) => PRESETS[id].startAt ?? null)).toEqual([
      unitOf('dusk'),
      null,
      null,
      null,
      85,
      null,
    ]);
    expect(PRESET_IDS.map((id) => PRESETS[id].pauseAt ?? null)).toEqual([
      null,
      unitOf('peak'),
      unitOf('southTop'),
      unitOf('peak'),
      null,
      unitOf('dusk'),
    ]);
    PRESET_IDS.forEach((id) => {
      const { startAt = 0, pauseAt = 0 } = PRESETS[id];
      expect(Math.max(startAt, pauseAt)).toBeLessThan(CYCLE);
    });
  });

  it('put every choice of the reader back', () => {
    PRESET_IDS.forEach((id) => {
      const { setup } = PRESETS[id];
      const { depthM, tower, wind, piece } = OPENING;
      expect(setup).toMatchObject({ watch: null, depthM, launchMs: null, tower, wind, piece });
    });
  });

  it('cut the ground open where the chapter looks below it', () => {
    const cut = PRESET_IDS.filter((id) => PRESETS[id].setup.look === 'cut');
    expect(cut).toEqual(['reservoir', 'gas', 'forecast']);
    const lifted = PRESET_IDS.filter((id) => PRESETS[id].view.ground);
    expect(lifted).toEqual(['reservoir', 'forecast']);
  });

  it('name the view of the chapter', () => {
    PRESET_IDS.forEach((id) => {
      const store = createVolcanoStore();
      store.getState().applyPreset(id);
      expect(viewOf(store.getState(), store.getState().phase)).toBe(PRESETS[id].camera);
    });
  });
});

describe('the labels of the views', () => {
  it('are few on a phone, and always some of those on a wide stage', () => {
    CAMERA_VIEW_IDS.forEach((view) => {
      const { wide, small } = VIEW_LABELS[view];
      expect(small.length).toBeGreaterThan(0);
      expect(small.length).toBeLessThanOrEqual(MOST_ON_A_PHONE);
      small.forEach((part) => expect(wide).toContain(part));
      expect(new Set(wide).size).toBe(wide.length);
    });
  });

  it('leave the round picture free on a phone', () => {
    expect(VIEW_LABELS.pipe.small).toEqual(['firstBubbles', 'fragmentation']);
  });
});
