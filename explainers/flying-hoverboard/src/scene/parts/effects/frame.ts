import { Matrix4, Quaternion, Vector3 } from 'three';
import type { FlightReading } from '../../../ids';
import { boardPoint, boardQuaternion } from '../../pose';

const UNIT = new Vector3(1, 1, 1);
const origin = new Vector3();

export interface BoardFrame {
  matrix: Matrix4;
  turn: Quaternion;
  inverse: Quaternion;
}

export function boardFrame(flight: FlightReading, target: BoardFrame): BoardFrame {
  target.turn.copy(boardQuaternion(flight));
  target.inverse.copy(target.turn).invert();
  target.matrix.compose(origin.set(...boardPoint(flight, [0, 0, 0])), target.turn, UNIT);
  return target;
}

export function emptyFrame(): BoardFrame {
  return { matrix: new Matrix4(), turn: new Quaternion(), inverse: new Quaternion() };
}
