import { describe, expect, it } from 'vitest';
import { PRESET_IDS } from '../ids';
import { shownOf } from '../model/assemblyState';
import { REST_UNITS, phaseAt } from '../model/clock';
import { PRESETS } from './presets';

const AIR_IN = ['spin', 'funnel'];

describe('the chapters', () => {
  it.each(PRESET_IDS)('%s opens on the day itself or on what its own slider shows', (id) => {
    const { setup, view, pauseAt, labels, highlight } = PRESETS[id];
    const shown = shownOf({ ...setup, preset: id, view: { ...view, labels: true }, rides: 0 });
    expect(shown).toBe(id === 'spin' ? 'ring' : id === 'house' ? 'house' : 'clock');
    expect(setup.held).toBe(true);
    expect(pauseAt).toBe(REST_UNITS[id]);
    expect(labels?.length).toBeGreaterThan(0);
    expect(highlight).toEqual([]);
  });

  it('draw the air only where the text speaks of it, and the radar alone', () => {
    PRESET_IDS.forEach((id) => {
      const { air, radar, clouds } = PRESETS[id].view;
      expect(air, id).toBe(AIR_IN.includes(id));
      expect(radar, id).toBe(id === 'radar');
      expect(clouds, id).toBe(id !== 'radar' && id !== 'spin');
    });
  });

  it('the end waits in the last part of the run', () => {
    expect(phaseAt(PRESETS.end.pauseAt)).toBe('rope');
  });
});
