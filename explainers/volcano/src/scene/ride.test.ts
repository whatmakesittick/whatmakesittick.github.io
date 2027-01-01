import { describe, expect, it } from 'vitest';
import { RIDE_S, RIDE_TOTAL_S } from '../model';
import { Ride } from './ride';

const FOUNTAIN_M = 390;
const FRAME_S = 0.02;

function rideAt(seconds: number): Ride {
  const ride = new Ride();
  ride.advance(seconds);
  return ride;
}

describe('the ride', () => {
  it('shows the inside of the pipe until it is out', () => {
    expect(rideAt(0).rush()?.ahead).toBeGreaterThan(100);
    expect(rideAt(RIDE_S.pipe).rush()).not.toBeNull();
    expect(rideAt(RIDE_S.pipe + 0.2).rush()).toBeNull();
  });

  it('looks up in the pipe and down from the top', () => {
    const below = rideAt(1).pose(FOUNTAIN_M);
    expect(below.target.y).toBeGreaterThan(below.position.y);
    expect(Math.hypot(below.position.x, below.position.z)).toBeCloseTo(0);
    const top = rideAt(RIDE_TOTAL_S).pose(FOUNTAIN_M);
    expect(top.target.y).toBeLessThan(top.position.y);
  });

  it('turns without a jump', () => {
    const ride = new Ride();
    const towards = () => {
      const { position, target } = ride.pose(FOUNTAIN_M);
      return target.sub(position).normalize();
    };
    let before = towards();
    while (!ride.arrived) {
      ride.advance(FRAME_S);
      const now = towards();
      expect(now.angleTo(before)).toBeLessThan(0.05);
      before = now;
    }
  });

  it('reads the depth on the way up and the height in the air', () => {
    const deep = rideAt(0);
    deep.pose(FOUNTAIN_M);
    expect(deep.reading.depthM).toBeGreaterThan(1000);
    expect(deep.reading.heightM).toBeCloseTo(0);
    const high = rideAt(RIDE_TOTAL_S);
    high.pose(FOUNTAIN_M);
    expect(high.reading.depthM).toBeCloseTo(0);
    expect(high.reading.heightM).toBeGreaterThan(FOUNTAIN_M);
  });
});
