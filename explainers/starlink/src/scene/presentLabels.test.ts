import { describe, expect, it, vi } from 'vitest';
import { NET_IDS, PART_IDS, PHASE_IDS, PRESET_IDS, RACE_IDS, ROUTE_IDS, STAGE_IDS } from '../ids';
import type { PartId, PhaseId } from '../ids';
import { PHASES, STAGES } from '../model/clock';
import { LABEL_PRIORITY } from '../model/layout';
import { PRESETS } from '../state';
import type { LabelSource } from '../state';
import { PresentLabels, isSmall, labelsOf } from './presentLabels';
import { EVERY_STAGE } from './stages.testkit';

const AT_SEA: LabelSource = {
  preset: 'dish',
  trip: false,
  race: null,
  route: 'ocean',
  phase: 0,
  height: 480,
  net: 'all',
};
const SMALL_TRIP: Readonly<Record<PhaseId, readonly PartId[]>> = {
  send: ['boat'],
  up: ['message', 'boat'],
  space: ['message', 'boat'],
  down: ['station'],
  london: ['london'],
  back: ['message'],
};

describe('starlink labels', () => {
  it('ranks every part once', () => {
    expect([...LABEL_PRIORITY].sort()).toEqual([...PART_IDS].sort());
  });

  it('takes the stages of a phone for small', () => {
    const small = EVERY_STAGE.filter(([, size]) => isSmall(size)).map(([name]) => name);
    expect(small).toEqual(['a phone', 'a tall phone', 'an expanded phone', 'a phone on its side']);
  });

  it('names the parts of the chapter in its own view, and fewer on a phone', () => {
    PRESET_IDS.filter((preset) => preset !== 'laser').forEach((preset) => {
      const { labels, smallLabels } = PRESETS[preset];
      expect(labelsOf({ ...AT_SEA, preset }, false)).toBe(labels);
      expect(labelsOf({ ...AT_SEA, preset }, true)).toBe(smallLabels);
    });
  });

  it('names the part of the way where the message is, in every chapter', () => {
    PRESET_IDS.forEach((preset) =>
      ROUTE_IDS.forEach((route) =>
        PHASE_IDS.forEach((id) => {
          const source = { ...AT_SEA, preset, route, trip: true, phase: PHASES[id].start };
          expect(labelsOf(source, true)).toEqual(SMALL_TRIP[id]);
          const labels = labelsOf(source, false);
          expect(labels).toEqual(expect.arrayContaining(['boat', 'london']));
          expect(labels.includes('laser')).toBe(route === 'ocean' && id !== 'london');
          expect(labels.includes('lastSatellite')).toBe(route === 'ocean');
          expect(labels.includes('cable')).toBe(id === 'london');
          expect(labelsOf({ ...source }, false)).toBe(labels);
        }),
      ),
    );
  });

  it('names the ring on a phone only once the satellite is far above it', () => {
    const at = (height: number) => labelsOf({ ...AT_SEA, preset: 'low', height }, true);
    expect(at(480)).toEqual(['ladderSatellite']);
    expect(at(690)).toEqual(['ladderSatellite']);
    expect(at(700)).toEqual(['lowOrbit']);
    expect(at(35_786)).toEqual(['lowOrbit']);
  });

  it('names the satellites of the net only when there are many', () => {
    const labels = NET_IDS.map((net) => labelsOf({ ...AT_SEA, preset: 'net', net }, false));
    expect(labels).toEqual([['reader'], ['reader'], ['reader', 'net'], ['reader', 'net']]);
  });

  it('names both ends of a race and both kinds of light', () => {
    const ends = RACE_IDS.map((race) => {
      const labels = labelsOf({ ...AT_SEA, race }, false);
      expect(labels.slice(2)).toEqual(['laser', 'cable']);
      return labels.slice(0, 2);
    });
    expect(ends).toEqual([
      ['station', 'london'],
      ['boat', 'station'],
      ['newYork', 'london'],
    ]);
    expect(labelsOf({ ...AT_SEA, race: 'short' }, true)).toEqual(['laser', 'cable']);
  });

  it('follows the stages of a life', () => {
    const labels = STAGE_IDS.map((stage) =>
      labelsOf({ ...AT_SEA, preset: 'life', phase: STAGES[stage].still }, true),
    );
    expect(labels).toEqual([['stack'], ['engine'], ['wings', 'engine'], ['debris'], ['glow']]);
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
    expect(shown()).toEqual(SMALL_TRIP.send);
    labels.setWanted(new Set());
    expect(shown()).toEqual([]);
  });
});
