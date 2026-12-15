import type { Object3D } from 'three';
import type { ChaseTarget, Point, VehicleReading } from '../ids';
import { VEHICLE_CATCH_HEIGHT, VEHICLE_HEIGHT } from '../model/layout';

const HALF = 0.5;

export function vehicleAxisPoint(vehicle: VehicleReading, aboveBase: number): Point {
  const [x, y, z] = vehicle.catchCentre;
  const lever = aboveBase - VEHICLE_CATCH_HEIGHT[vehicle.id];
  return [x - lever * Math.sin(vehicle.tilt), y + lever * Math.cos(vehicle.tilt), z];
}

export function vehicleBase(vehicle: VehicleReading): Point {
  return vehicleAxisPoint(vehicle, 0);
}

export function vehicleCentre(vehicle: VehicleReading): Point {
  return vehicleAxisPoint(vehicle, VEHICLE_HEIGHT[vehicle.id] * HALF);
}

export function applyVehiclePose(object: Object3D, vehicle: VehicleReading): void {
  object.position.set(...vehicleBase(vehicle));
  object.rotation.set(0, 0, vehicle.tilt);
  object.visible = vehicle.visible;
}

export function chaseTargetOf(vehicle: VehicleReading): ChaseTarget {
  return {
    position: vehicleCentre(vehicle),
    heading: 0,
    pitch: vehicle.tilt,
    roll: 0,
    span: VEHICLE_HEIGHT[vehicle.id],
  };
}
