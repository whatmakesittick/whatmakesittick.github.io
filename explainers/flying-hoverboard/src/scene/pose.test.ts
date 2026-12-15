import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import { toRadians } from '@core/math';
import { CAMERA_VIEW_IDS } from '../ids';
import type { FlightReading } from '../ids';
import { flightAt } from '../model';
import { VIEW_ANGLES, applyBoardPose, boardPoint, chaseTargetOf, viewDirection } from './pose';

function tilted(tilt: number, roll: number): FlightReading {
  return { ...flightAt(13, 75, 'all'), tilt, roll };
}

describe('pose', () => {
  it('puts the leg tips on the pad before lift-off', () => {
    const flight = flightAt(1, 75, 'all');
    const [x, y, z] = boardPoint(flight, [0, 0, 0]);
    expect([x, y, z].map((value) => Math.round(value * 1e9) / 1e9)).toEqual([0, 0, 0]);
  });

  it('drops the nose for a positive tilt and the toe side for a positive roll', () => {
    const nose = boardPoint(tilted(toRadians(10), 0), [1, 1.16, 0]);
    const toe = boardPoint(tilted(0, toRadians(10)), [0, 1.16, 1]);
    const centre = flightAt(13, 75, 'all').position;
    expect(nose[1]).toBeLessThan(centre[1]);
    expect(toe[1]).toBeLessThan(centre[1]);
  });

  it('turns about the centre of mass', () => {
    const flight = tilted(toRadians(12), toRadians(-4));
    const centre = boardPoint(flight, [0, flight.comHeight, 0]);
    centre.forEach((value, index) => expect(value).toBeCloseTo(flight.position[index], 9));
    const board = new Group();
    applyBoardPose(board, flight);
    board.updateMatrixWorld();
    const origin = boardPoint(flight, [0, 0, 0]);
    expect(board.position.toArray()).toEqual(origin);
  });

  it('chases with the nose-up pitch and a 3 m span', () => {
    const chase = chaseTargetOf(flightAt(19.5, 75, 'all'));
    expect(chase.pitch).toBeLessThan(0);
    expect(chase.span).toBe(3);
  });

  it('places the gorge chase behind the board on the toe side', () => {
    const [x, y, z] = viewDirection(VIEW_ANGLES.gorgeChase);
    expect(x).toBeLessThan(0);
    expect(z).toBeGreaterThan(0);
    expect(y).toBeGreaterThan(0);
    CAMERA_VIEW_IDS.forEach((id) => expect(viewDirection(VIEW_ANGLES[id])[2]).toBeGreaterThan(0));
  });
});
