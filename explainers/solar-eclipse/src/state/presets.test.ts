import { describe, expect, it } from 'vitest';
import { PART_IDS, PRESET_IDS } from '../ids';
import { START_UNITS, runOf, viewOf, secondsAt } from '../model';
import { PRESETS } from './presets';
import { fitted } from './rules';

describe('the chapters', () => {
  it.each(PRESET_IDS)('%s names its own view, moment and labels', (id) => {
    const { camera, startAt, pauseAt, setup, view, labels, highlight } = PRESETS[id];
    const inputs = { ...setup, preset: id, view: { ...view, labels: true } };
    const unit = startAt ?? pauseAt ?? -1;
    expect(unit).toBe(START_UNITS[id]);
    expect(viewOf(inputs, unit, secondsAt(unit, runOf(inputs)))).toBe(camera);
    expect(fitted(inputs)).toEqual(inputs);
    expect(PART_IDS).toEqual(expect.arrayContaining([...labels]));
    expect(highlight).toEqual([]);
  });

  it('rest where the reader has to compare, and play everywhere else', () => {
    const resting = PRESET_IDS.filter((id) => PRESETS[id].pauseAt !== undefined);
    expect(resting).toEqual(['discs', 'months']);
  });
});
