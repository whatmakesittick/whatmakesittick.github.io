import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BOOSTER, SHIP } from '../model/layout';
import { runAt } from '../model/run';
import { applyVehiclePose, chaseTargetOf, vehicleAxisPoint, vehicleBase } from './pose';

function placed(phase: number): { object: Object3D; catchCentre: readonly number[] } {
  const { vehicle } = runAt(phase);
  const object = new Object3D();
  applyVehiclePose(object, vehicle);
  object.updateMatrixWorld(true);
  return { object, catchCentre: vehicle.catchCentre };
}

describe('vehicle pose', () => {
  it('stands the hanging booster with its base under the catch points', () => {
    const { vehicle } = runAt(58);
    expect(vehicleBase(vehicle)[1]).toBeCloseTo(BOOSTER.hangBase, 9);
  });

  it('keeps the catch points where the model puts them at any tilt', () => {
    [
      [10, BOOSTER.catchHeight],
      [75, SHIP.catchHeight],
      [86, SHIP.catchHeight],
    ].forEach(([phase, catchHeight]) => {
      const { object, catchCentre } = placed(phase);
      const world = object.localToWorld(new Vector3(0, catchHeight, 0));
      world.toArray().forEach((value, axis) => expect(value).toBeCloseTo(catchCentre[axis], 6));
    });
  });

  it('points the belly-flopping ship nose toward the sea', () => {
    const { vehicle } = runAt(75);
    const nose = vehicleAxisPoint(vehicle, SHIP.height);
    expect(nose[0]).toBeGreaterThan(vehicle.catchCentre[0]);
    expect(nose[1]).toBeCloseTo(vehicle.catchCentre[1], 6);
  });

  it('frames the chase on the vehicle centre with its height as the span', () => {
    const target = chaseTargetOf(runAt(20).vehicle);
    expect(target.span).toBe(BOOSTER.height);
  });
});
