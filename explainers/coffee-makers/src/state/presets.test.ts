import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS, PART_IDS, PRESET_IDS } from '../ids';
import { BED_PARTS, CUP_PARTS } from '../model/layout';
import { DEFAULT_VIEW, PRESETS, VIEW_LABELS } from './presets';

const START_AT = { job: 40, moka: 200, drip: 240, espresso: 160, puck: 470 } as const;

describe('presets', () => {
  it('has one preset per id', () => {
    expect(Object.keys(PRESETS)).toEqual([...PRESET_IDS]);
  });

  it('uses known cameras, labels and highlights', () => {
    for (const preset of Object.values(PRESETS)) {
      expect(CAMERA_VIEW_IDS).toContain(preset.camera);
      for (const part of [...(preset.labels ?? []), ...(preset.highlight ?? [])]) {
        expect(PART_IDS).toContain(part);
      }
    }
  });

  it('pauses the cup chapter and seeks the others', () => {
    expect(PRESETS.cup.pauseAt).toBe(990);
    expect(PRESETS.cup.startAt).toBeUndefined();
    for (const [id, units] of Object.entries(START_AT)) {
      expect(PRESETS[id as keyof typeof START_AT].startAt).toBe(units);
    }
  });

  it('gives every preset its own copy of the default view', () => {
    const views = Object.values(PRESETS).map((preset) => preset.view);
    expect(new Set(views).size).toBe(views.length);
    views.forEach((view) => {
      expect(view).toEqual(DEFAULT_VIEW);
      expect(view).not.toBe(DEFAULT_VIEW);
    });
  });

  it('shows the cutaway and the labels in every chapter', () => {
    for (const preset of Object.values(PRESETS)) {
      expect(preset.view).toEqual({ cutaway: true, labels: true });
    }
  });

  it('reuses the layout part sets for the bed and cups views', () => {
    expect(VIEW_LABELS.bed).toBe(BED_PARTS);
    expect(VIEW_LABELS.cups).toBe(CUP_PARTS);
  });
});
