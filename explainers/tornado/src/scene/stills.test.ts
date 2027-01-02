import { describe, expect, it } from 'vitest';
import { RIDE_STAGE_IDS } from '../ids';
import { rideStageAt } from '../model/ride';
import { stillAt } from './stills';

describe('the flight in still pictures', () => {
  it('shows one picture for two seconds each and then the chapter', () => {
    const shown = [0, 1.9, 2.1, 4.1, 6.1, 7.9, 8.1].map(stillAt);
    expect(shown[0]).toBe(shown[1]);
    expect(new Set(shown).size).toBe(5);
    expect(shown.at(-1)).toBeNull();
  });

  it('goes from the grass to above the cloud', () => {
    const stages = [0, 2, 4, 6].map((seconds) => rideStageAt(stillAt(seconds) ?? 0));
    expect(stages).toEqual(['grass', 'round', 'inside', 'above']);
    stages.forEach((stage) => expect(RIDE_STAGE_IDS).toContain(stage));
  });
});
