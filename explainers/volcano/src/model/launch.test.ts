import { describe, expect, it } from 'vitest';
import { RECORD_IDS } from '../ids';
import { LAUNCH_RANGE, RECORDS, airSeconds, heightOf, kmhOf, speedOf, towersOf } from './launch';

describe('launch', () => {
  it('needs 88 metres a second for the fountain of episode 42', () => {
    const speed = speedOf(RECORDS.episode42);
    expect(speed).toBeCloseTo(88.03, 2);
    expect(kmhOf(speed)).toBeCloseTo(317, 0);
    expect(airSeconds(speed)).toBeCloseTo(17.9, 1);
    expect(heightOf(speed)).toBeCloseTo(395, 6);
  });

  it('reaches every record within the slider', () => {
    RECORD_IDS.forEach((id) => {
      expect(speedOf(RECORDS[id])).toBeGreaterThan(LAUNCH_RANGE.min);
      expect(speedOf(RECORDS[id])).toBeLessThan(LAUNCH_RANGE.max);
    });
  });

  it('compares with the Eiffel Tower', () => {
    expect(RECORD_IDS.map((id) => towersOf(RECORDS[id]).toFixed(1))).toEqual(['1.2', '1.6', '1.8']);
  });
});
