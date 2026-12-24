import type { Vector3 } from 'three';
import { Matrix4 } from 'three';
import type { CurveLine } from '../../geometry/repair/rig';
import { lineBetween } from '../../geometry/repair/softLine';
import { spot } from '../../geometry/repair/solids';
import type { Point3 } from '../../geometry/repair/solids';
import { sway } from './moment';
import type { Performer } from './moment';

interface Tether {
  readonly length: number;
  readonly hip: Point3;
}

const FREE: Tether = { length: 1.75, hip: [0.2, 0.94, 0.1] };
const PLATE: Tether = { length: 1.35, hip: [0.2, 0.94, 0.02] };
const RAIL_END: Point3 = [2.18, 0.8, 0.46];
const PLATE_EDGE: Point3 = [0.24, -0.02, -0.14];
const QUARTER = Math.PI / 2;
const DRIFT = 0.35;

function slack(from: Matrix4, to: Matrix4, length: number, phase: number, seed: number): CurveLine {
  const wander = (turn: number) =>
    new Matrix4()
      .makeRotationX(DRIFT * sway(phase * 0.7, seed + turn))
      .multiply(new Matrix4().makeRotationZ(DRIFT * sway(phase * 0.6, seed + turn + 2)));
  return lineBetween(from.multiply(wander(0)), to.multiply(wander(5)), length);
}

export function hipToHandrail({ frame }: Performer, phase: number): CurveLine {
  const hip = frame.clone().multiply(spot(FREE.hip, 0.5, 0, -QUARTER * 0.8));
  return slack(hip, spot(RAIL_END, -0.4, 0, 0.5), FREE.length, phase, 1);
}

export function hipToFootPlate({ frame }: Performer, phase: number): CurveLine {
  const hip = frame.clone().multiply(spot(PLATE.hip, 0.2, 0, -QUARTER * 0.9));
  const edge = frame.clone().multiply(spot(PLATE_EDGE, -0.5, 0, -QUARTER * 0.7));
  return slack(hip, edge, PLATE.length, phase, 7);
}

export function turnLeftTowards(frame: Matrix4, target: Vector3): number {
  const { x, z } = target.clone().applyMatrix4(frame.clone().invert());
  return Math.atan2(x, z);
}
