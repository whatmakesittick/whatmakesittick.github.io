import { describe, expect, it } from 'vitest';
import { PRESET_IDS } from '../ids';
import { PRESETS } from './presets';

const MOST_ON_A_PHONE = 4;

describe('starlink presets', () => {
  it('opens each chapter at its camera and its moment', () => {
    expect(
      PRESET_IDS.map((id) => {
        const { camera, pauseAt, startAt, speed } = PRESETS[id];
        return [camera, pauseAt, startAt, speed];
      }),
    ).toEqual([
      ['deck', 0, undefined, 1],
      ['ladder', 0, undefined, 1],
      ['sky', 17, undefined, 1],
      ['route', undefined, 15, 1],
      ['globe', 0, undefined, 1],
      ['stack', undefined, 0, 1],
    ]);
  });

  it('puts every choice back and leaves the label toggle untouched', () => {
    PRESET_IDS.forEach((id) => {
      const { setup, view, highlight } = PRESETS[id];
      expect(setup).toEqual({
        route: 'ocean',
        aim: null,
        antennas: 'many',
        height: 480,
        sky: 0,
        race: null,
        net: 'all',
        latitude: 40,
        trip: false,
      });
      expect(view).toEqual({ beams: true, lasers: true, net: true });
      expect(highlight).toEqual([]);
    });
  });

  it('names on a phone some of the parts it names on a desktop', () => {
    PRESET_IDS.forEach((id) => {
      const { labels, smallLabels } = PRESETS[id];
      expect(new Set(labels).size).toBe(labels.length);
      expect(labels).toEqual(expect.arrayContaining([...smallLabels]));
      expect(smallLabels.length).toBeLessThanOrEqual(MOST_ON_A_PHONE);
    });
  });
});
