import { describe, expect, it } from 'vitest';
import { PART_IDS, PRESET_IDS, WORLD_PARTS } from '../ids';
import { OPENING, START_UNITS, viewOf } from '../model';
import { PRESETS, START_PRESET } from './presets';

describe('the chapters', () => {
  it.each(PRESET_IDS)('%s starts where the clock says, with labels of its own world', (id) => {
    const { startAt, pauseAt, setup, labels, highlight, speed } = PRESETS[id];
    expect(startAt ?? pauseAt).toBe(START_UNITS[id]);
    expect(speed).toBe(1);
    expect(highlight).toEqual([]);
    expect(labels).not.toHaveLength(0);
    labels.forEach((part) => {
      expect(PART_IDS).toContain(part);
      expect(WORLD_PARTS[setup.sight]).toContain(part);
    });
  });

  it.each(PRESET_IDS)('%s frames the view that its place asks for', (id) => {
    const { camera, setup } = PRESETS[id];
    expect(viewOf({ ...setup, preset: id })).toBe(camera);
  });

  it('only stops the clock beside the electrons', () => {
    expect(PRESET_IDS.filter((id) => PRESETS[id].pauseAt !== undefined)).toEqual(['colours']);
  });

  it('opens in the first chapter', () => {
    expect(START_PRESET).toBe(OPENING.preset);
    expect(PRESETS[START_PRESET].setup.sight).toBe(OPENING.sight);
  });
});
