import { Quaternion, Vector3 } from 'three';
import type { Object3D } from 'three';
import type { CameraView, FlightReading, Point } from '../ids';
import type { DirectionAngles } from '../theme';

export const CHASE_SPAN_M = 3;

export const VIEW_ANGLES: Readonly<Record<CameraView, DirectionAngles>> = {
  boardWide: { azimuthDeg: 157, elevationDeg: 12 },
  liftLow: { azimuthDeg: 170, elevationDeg: 2.5 },
  motorClose: { azimuthDeg: 108, elevationDeg: 9 },
  gorgeChase: { azimuthDeg: 172, elevationDeg: 4 },
  discsAbove: { azimuthDeg: 90, elevationDeg: 70 },
  failureClose: { azimuthDeg: 28, elevationDeg: 15 },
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
