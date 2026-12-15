import { describe, expect, it } from 'vitest';
import { Group, Vector3 } from 'three';
import { BOARD, CYCLE_SECONDS, MOTORS, RIDER, flightAt } from '../model';
import { applyBoardPose, boardPoint } from './pose';
import { boardRegion, fixedRegion } from './regions';

const PROP_RADIUS = 0.3048;

describe('regions', () => {
  it('holds every propeller tip and the helmet through the flight', () => {
    [0, 6, 19.5, 37, 53.5, CYCLE_SECONDS].forEach((phase) => {
      const flight = flightAt(phase, 75, 'all');
      const board = new Group();
      applyBoardPose(board, flight);
      board.updateMatrix();
      const region = boardRegion(board.matrix);
      MOTORS.forEach(({ x, z }) => {
        const tip = boardPoint(flight, [x + Math.sign(x) * PROP_RADIUS, BOARD.propY, z]);
        expect(region.containsPoint(new Vector3(...tip))).toBe(true);
      });
      const helmet = boardPoint(flight, [0, RIDER.soleY + RIDER.stature, 0]);
      expect(region.containsPoint(new Vector3(...helmet))).toBe(true);
    });
  });

  it('spans the run from the pad to the platform', () => {
    const run = fixedRegion('run');
    expect(run.min.x).toBeLessThan(0);
    expect(run.max.x).toBeGreaterThan(272);
  });
});
