import { describe, expect, it } from 'vitest';
import { PRESET_IDS } from '../ids';
import { PRESETS } from './presets';

describe('el nino presets', () => {
  it('opens each chapter at its month, speed and camera', () => {
    expect(
      PRESET_IDS.map((id) => {
        const { pauseAt, startAt, speed, camera } = PRESETS[id];
        return [pauseAt, startAt, speed, camera];
      }),
    ).toEqual([
      [0.5, undefined, 1, 'tank'],
      [10.5, undefined, 1, 'coast'],
      [undefined, 1.9, 0.5, 'crossing'],
      [undefined, 4, 0.5, 'sky'],
      [undefined, 9, 0.5, 'storms'],
      [undefined, 12.25, 0.5, 'watch'],
    ]);
  });

  it('shows the event everywhere but at the coast', () => {
    PRESET_IDS.forEach((id) => {
      expect(PRESETS[id].setup).toEqual({
        year: id === 'cold' ? 'normal' : 'el-nino',
        waves: 'series',
        wind: null,
        link: null,
        place: null,
      });
    });
  });

  it('names on a phone the words that the chapter sets in bold', () => {
    const { tilt, wave, ending } = PRESETS;
    expect(tilt.smallLabels).toEqual(['warmLayer', 'coldWater', 'thermocline', 'tradeWind']);
    expect(wave.smallLabels).toEqual(['windBurst', 'kelvinWave', 'floats', 'thermocline']);
    expect(ending.smallLabels).toEqual(['buoys', 'argo', 'satellite', 'rossbyWave', 'kelvinWave']);
  });

  it('dims no part, stretches the height and leaves the label toggle untouched', () => {
    PRESET_IDS.forEach((id) => {
      const { labels, smallLabels, highlight, view } = PRESETS[id];
      expect(highlight).toEqual([]);
      expect(view).toEqual({ wind: true, clouds: true, temperature: true, trueShape: false });
      expect(new Set(labels).size).toBe(labels.length);
      expect(labels).toEqual(expect.arrayContaining([...smallLabels]));
      expect(labels).not.toContain('wholeOcean');
    });
  });
});
