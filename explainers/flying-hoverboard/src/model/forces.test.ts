import { describe, expect, it } from 'vitest';
import { flightAt } from './flight';
import { dragN, forcesAt, motorArrowScale, workingMean } from './forces';

describe('forces', () => {
  it('reads thrust in weights and drag of about 39 N at 29 km/h', () => {
    const cruise = forcesAt(flightAt(37, 75, 'all'), 75);
    expect(cruise.thrust).toBeCloseTo(1.0005, 3);
    expect(dragN(8)).toBeCloseTo(39.2, 1);
    expect(cruise.sideways).toBeCloseTo(cruise.drag, 6);
  });

  it('draws motor differences three times larger and nothing on the stopped motor', () => {
    expect(motorArrowScale(10, 10)).toBe(1);
    expect(motorArrowScale(11, 10)).toBeCloseTo(1.2, 9);
    const flight = flightAt(20, 75, 'oneOut');
    expect(motorArrowScale(flight.motorThrustsN[0], workingMean(flight))).toBe(0);
  });
});
