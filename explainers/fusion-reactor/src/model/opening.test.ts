import { describe, expect, it } from 'vitest';
import { HALF_TRAVEL_M } from './geometry';
import {
  OPENING,
  easeHalves,
  isMoving,
  machineAt,
  openingFromClosed,
  retarget,
  ringMask,
  settledAt,
} from './opening';

const FIRST_LIGHT_S = 4;

describe('opening', () => {
  it('holds the closed machine, then rests parted before first light', () => {
    const start = openingFromClosed('parted');
    const held = easeHalves(start, OPENING.hold);
    expect(machineAt(held)).toEqual(machineAt(settledAt('closed')));
    const done = easeHalves(start, OPENING.hold + OPENING.move);
    expect(OPENING.hold + OPENING.move).toBeLessThan(FIRST_LIGHT_S);
    expect(isMoving(done)).toBe(false);
    expect(machineAt(done).travel).toEqual({ near: HALF_TRAVEL_M, far: HALF_TRAVEL_M });
    expect(machineAt(done).cryostatShare).toBe(0);
  });

  it('hides the ring while a magnet passes through its place', () => {
    expect(ringMask({ near: 0, far: 0 })).toBe(1);
    expect(ringMask({ near: 1.2, far: 1.2 })).toBe(0);
    expect(ringMask({ near: HALF_TRAVEL_M, far: 0 })).toBe(1);
  });

  it('changes its target without a jump', () => {
    const midway = easeHalves(openingFromClosed('parted'), 2);
    const turned = retarget(midway, 'half');
    expect(machineAt(turned).travel).toEqual(machineAt(midway).travel);
    expect(retarget(turned, 'half')).toBe(turned);
  });
});
