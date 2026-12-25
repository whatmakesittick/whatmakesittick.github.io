import { describe, expect, it, vi } from 'vitest';
import { LABEL_PRIORITY, PART_IDS, PLACE_IDS, PRESET_IDS } from '../ids';
import type { PlaceId, PresetId } from '../ids';
import { PRESETS, createElNinoStore } from '../state';
import type { ViewSource } from '../state';
import { PresentLabels, isSmall, labelsOf } from './presentLabels';
import { EVERY_STAGE } from './stages.testkit';

const { view: STRETCHED } = createElNinoStore().getState();
const REAL = { ...STRETCHED, trueShape: true };
const FEWEST = 2;
const MOST_ON_A_PHONE = 5;

function source(preset: PresetId, place: PlaceId | null = null, view = STRETCHED): ViewSource {
  return { preset, place, view };
}

describe('el nino labels', () => {
  it('ranks every part once', () => {
    expect([...LABEL_PRIORITY].sort()).toEqual([...PART_IDS].sort());
  });

  it('takes the stages of a phone for small', () => {
    const small = EVERY_STAGE.filter(([, size]) => isSmall(size)).map(([name]) => name);
    expect(small).toEqual(['a phone', 'an expanded phone', 'a phone on its side']);
  });

  it('names the parts of the chapter, and fewer on a phone', () => {
    PRESET_IDS.forEach((preset) => {
      const { labels, smallLabels } = PRESETS[preset];
      expect(labelsOf(source(preset), false)).toBe(labels);
      expect(labelsOf(source(preset), true)).toBe(smallLabels);
      expect(smallLabels.length).toBeGreaterThanOrEqual(FEWEST);
      expect(smallLabels.length).toBeLessThanOrEqual(MOST_ON_A_PHONE);
    });
  });

  it('names the map in the real proportions, in every chapter', () => {
    PRESET_IDS.forEach((preset) =>
      [true, false].forEach((small) =>
        expect(labelsOf(source(preset, null, REAL), small)).toEqual([
          'wholeOcean',
          'indonesia',
          'southAmerica',
        ]),
      ),
    );
  });

  it('names Piura in its own view, in place of South America', () => {
    [true, false].forEach((small) => {
      const labels = labelsOf(source('storms', 'piura'), small);
      const usual = labelsOf(source('storms'), small);
      expect(labels).toContain('piura');
      expect(labels).toEqual(usual.map((part) => (part === 'southAmerica' ? 'piura' : part)));
      expect(labelsOf(source('storms', 'piura', REAL), small)).not.toContain('piura');
    });
    PRESET_IDS.forEach((preset) => expect(PRESETS[preset].labels).not.toContain('piura'));
  });

  it('names Indonesia on a phone that looks at it', () => {
    PLACE_IDS.filter((place) => place !== 'piura').forEach((place) =>
      expect(labelsOf(source('storms', place), true)).toEqual(
        place === 'indonesia' ? ['indonesia', 'warmLayer'] : PRESETS.storms.smallLabels,
      ),
    );
  });

  it('follows the label toggle and passes only changes on', () => {
    const policy = { setWanted: vi.fn() };
    const labels = new PresentLabels(policy);
    const shown = () => [...(policy.setWanted.mock.lastCall?.[0] ?? [])];
    labels.refresh(source('tilt'), true);
    expect(shown()).toEqual([]);
    labels.setWanted(new Set(PRESETS.tilt.labels));
    expect(shown()).toEqual(PRESETS.tilt.smallLabels);
    policy.setWanted.mockClear();
    labels.refresh(source('tilt'), true);
    expect(policy.setWanted).not.toHaveBeenCalled();
    labels.refresh(source('tilt'), false);
    expect(shown()).toEqual(PRESETS.tilt.labels);
    labels.setWanted(new Set());
    expect(shown()).toEqual([]);
  });
});
