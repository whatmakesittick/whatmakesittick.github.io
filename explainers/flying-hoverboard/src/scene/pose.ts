import { Quaternion, Vector3 } from 'three';
import type { Object3D } from 'three';
import { toRadians } from '@core/math';
import type { CameraView, ChaseTarget, FlightReading, Point } from '../ids';

export const CHASE_SPAN_M = 3;

export interface ViewAngles {
  bearingDeg: number;
  elevationDeg: number;
}

export const VIEW_ANGLES: Readonly<Record<CameraView, ViewAngles>> = {
  boardWide: { bearingDeg: 157, elevationDeg: 12 },
  liftLow: { bearingDeg: 170, elevationDeg: 2.5 },
  motorClose: { bearingDeg: 108, elevationDeg: 9 },
  gorgeChase: { bearingDeg: 172, elevationDeg: 4 },
  discsAbove: { bearingDeg: 90, elevationDeg: 70 },
  failureClose: { bearingDeg: 28, elevationDeg: 15 },
};

const X_AXIS = new Vector3(1, 0, 0);
const Z_AXIS = new Vector3(0, 0, 1);

export function boardQuaternion(flight: Pick<FlightReading, 'tilt' | 'roll'>): Quaternion {
  const pitch = new Quaternion().setFromAxisAngle(Z_AXIS, -flight.tilt);
  const roll = new Quaternion().setFromAxisAngle(X_AXIS, flight.roll);
  return pitch.multiply(roll);
}

export function boardPoint(flight: FlightReading, local: Point): Point {
  const rotation = boardQuaternion(flight);
  const offset = new Vector3(local[0], local[1] - flight.comHeight, local[2]).applyQuaternion(
    rotation,
  );
  const [x, y, z] = flight.position;
  return [x + offset.x, y + offset.y, z + offset.z];
}

export function applyBoardPose(object: Object3D, flight: FlightReading): void {
  object.quaternion.copy(boardQuaternion(flight));
  object.position.set(...boardPoint(flight, [0, 0, 0]));
}

export function chaseTargetOf(flight: FlightReading): ChaseTarget {
  return {
    position: flight.position,
    heading: 0,
    pitch: -flight.tilt,
    roll: flight.roll,
    span: CHASE_SPAN_M,
  };
}

export function viewDirection({ bearingDeg, elevationDeg }: ViewAngles): Point {
  const bearing = toRadians(bearingDeg);
  const elevation = toRadians(elevationDeg);
  const level = Math.cos(elevation);
  return [level * Math.cos(bearing), Math.sin(elevation), level * Math.sin(bearing)];
}
