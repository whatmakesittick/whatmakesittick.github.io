import { describe, expect, it, vi } from 'vitest';
import { PART_IDS, PRESET_IDS, RACE_IDS, ROUTE_IDS, STAGE_IDS } from '../ids';
import type { PartId } from '../ids';
import { STAGES } from '../model/clock';
import { LABEL_PRIORITY } from '../model/layout';
import { PRESETS } from '../state';
import type { ViewSource } from '../state';
import { PresentLabels, isSmall, labelsOf } from './presentLabels';
import { EVERY_STAGE } from './stages.testkit';

const AT_SEA: ViewSource = { preset: 'dish', trip: false, race: null, route: 'ocean', phase: 0 };
const SMALL_TRIP: readonly PartId[] = ['message', 'boat', 'station', 'london'];

describe('starlink labels', () => {
  it('ranks every part once', () => {
    expect([...LABEL_PRIORITY].sort()).toEqual([...PART_IDS].sort());
  });

  it('takes the stages of a phone for small', () => {
    const small = EVERY_STAGE.filter(([, size]) => isSmall(size)).map(([name]) => name);
    expect(small).toEqual(['a phone', 'a tall phone', 'an expanded phone', 'a phone on its side']);
  });

  it('names the parts of the chapter in its own view, and fewer on a phone', () => {
    PRESET_IDS.forEach((preset) => {
      const { labels, smallLabels } = PRESETS[preset];
      expect(labelsOf({ ...AT_SEA, preset }, false)).toBe(labels);
      expect(labelsOf({ ...AT_SEA, preset }, true)).toBe(smallLabels);
    });
  });

  it('names the way of the message on the trip, in every chapter', () => {
    PRESET_IDS.forEach((preset) =>
      ROUTE_IDS.forEach((route) => {
        const source = { ...AT_SEA, preset, route, trip: true };
        expect(labelsOf(source, true)).toEqual(SMALL_TRIP);
        const labels = labelsOf(source, false);
        expect(labels).toEqual(expect.arrayContaining([...SMALL_TRIP]));
        expect(labels.includes('laser')).toBe(route === 'ocean');
      }),
    );
  });

  it('names both ends of a race and both kinds of light', () => {
    const ends = RACE_IDS.map((race) => {
      const labels = labelsOf({ ...AT_SEA, race }, true);
      expect(labels.slice(2)).toEqual(['laser', 'cable']);
      expect(labelsOf({ ...AT_SEA, race }, false)).toBe(labels);
      return labels.slice(0, 2);
    });
    expect(ends).toEqual([
      ['station', 'london'],
      ['boat', 'station'],
      ['newYork', 'london'],
    ]);
  });

  it('follows the stages of a life', () => {
    const labels = STAGE_IDS.map((stage) =>
      labelsOf({ ...AT_SEA, preset: 'life', phase: STAGES[stage].still }, true),
    );
    expect(labels).toEqual([
      ['stack'],
      ['engine'],
      ['wings', 'engine'],
      ['debris', 'wings'],
      ['glow'],
    ]);
  });

  it('follows the label toggle and passes only changes on', () => {
    const policy = { setWanted: vi.fn() };
    const labels = new PresentLabels(policy);
    const shown = () => [...(policy.setWanted.mock.lastCall?.[0] ?? [])];
    labels.refresh(AT_SEA, true);
    expect(shown()).toEqual([]);
    labels.setWanted(new Set(PRESETS.dish.labels));
    expect(shown()).toEqual(PRESETS.dish.smallLabels);
    policy.setWanted.mockClear();
    labels.refresh(AT_SEA, true);
    expect(policy.setWanted).not.toHaveBeenCalled();
    labels.refresh({ ...AT_SEA, trip: true }, true);
    expect(shown()).toEqual(SMALL_TRIP);
    labels.setWanted(new Set());
    expect(shown()).toEqual([]);
  });
});
