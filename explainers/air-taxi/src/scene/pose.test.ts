import { describe, expect, it } from 'vitest';
import { flightAt } from '../model/flight';
import { hubAt } from '../model/layout';
import { aircraftPosition, discFrames, toWorld } from './pose';

describe('pose', () => {
  it('puts the aircraft at its world position', () => {
    const flight = flightAt(50, 'allSix', 0);
    expect(aircraftPosition(flight)).toEqual([flight.worldX, flight.worldY, 0]);
    expect(toWorld(flight, [1, 2, 3])).toEqual([flight.worldX + 1, flight.worldY + 2, 3]);
  });

  it('builds the disc frames from the pod tilts', () => {
    const flight = flightAt(10, 'twoStopped', 0);
    const frames = discFrames(flight);
    expect(frames.map(({ station }) => station)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(frames[2].centre).toEqual(hubAt(3, flight.podTilt[2]));
    expect(frames[1].stopped).toBe(true);
  });
});
