import { describe, expect, it } from 'vitest';
import { MONTHS_PER_YEAR } from './calendar';
import {
  EVENT_ANOMALY_C,
  EVENT_RECORD,
  LA_NINA_RECORD,
  NORMAL_BOX_C,
  normalBoxAt,
} from './records';

const MEASURED_C = [
  26.01, 26.38, 27.04, 27.98, 28.58, 28.82, 28.86, 28.75, 28.85, 29.08, 29.12, 28.89, 28.93, 28.78,
  28.62, 28.6, 28.51, 27.34, 26.3, 25.57, 25.46, 25.25, 25.24, 24.91,
];
const ROUNDING_C = 0.021;

describe('records', () => {
  it('adds the anomaly to the normal month to give the measured temperature', () => {
    MEASURED_C.forEach((celsius, index) => {
      const read = NORMAL_BOX_C[index % MONTHS_PER_YEAR] + EVENT_ANOMALY_C[index];
      expect(Math.abs(read - celsius)).toBeLessThan(ROUNDING_C);
    });
  });

  it('passes through every monthly value in the middle of its month', () => {
    EVENT_ANOMALY_C.forEach((anomaly, index) => {
      expect(EVENT_RECORD.anomalyC(index + 0.5)).toBeCloseTo(anomaly);
    });
    expect(normalBoxAt(4.5)).toBeCloseTo(27.94);
  });

  it('repeats the normal year', () => {
    expect(normalBoxAt(3.2)).toBeCloseTo(normalBoxAt(3.2 + MONTHS_PER_YEAR));
  });

  it('starts and ends the la nina year at normal', () => {
    expect(LA_NINA_RECORD.anomalyC(0)).toBe(0);
    expect(LA_NINA_RECORD.heatC(24)).toBeCloseTo(0);
    expect(LA_NINA_RECORD.anomalyC(11.5)).toBeCloseTo(-1.69);
  });
});
