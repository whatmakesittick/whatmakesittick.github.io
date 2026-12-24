import type { Vector3 } from 'three';
import type { ScenePoint } from '../../../model/frame';
import type { Bin, Look } from '../../geometry/bin';
import { pipeGeometry, roundedRoute } from './route';
import { GEAR } from './tones';

const COUPLING_SIDES = 14;

export function pipe(
  bin: Bin,
  look: Look,
  corners: readonly ScenePoint[],
  radius: number,
  bend: number,
  sides = 10,
): void {
  const geometry = pipeGeometry(roundedRoute(corners, bend), radius, sides);
  bin.add(geometry, look);
  geometry.dispose();
}

const towards = (from: ScenePoint, out: Vector3, reach: number): ScenePoint => [
  from[0] + out.x * reach,
  from[1] + out.y * reach,
  from[2] + out.z * reach,
];

export function coupling(bin: Bin, at: ScenePoint, axis: Vector3, radius: number): void {
  const out = axis.clone().normalize();
  const part = (look: Look, from: number, to: number, wide: number): void => {
    bin.strut(look, towards(at, out, from), towards(at, out, to), wide, {
      sides: COUPLING_SIDES,
      capped: true,
    });
  };
  part(GEAR.fitting, -2.6 * radius, 2.6 * radius, radius * 1.45);
  part(GEAR.collar, -0.5 * radius, 0.5 * radius, radius * 2);
  part(GEAR.fitting, 0.9 * radius, 1.7 * radius, radius * 1.85);
  part(GEAR.fitting, -1.7 * radius, -0.9 * radius, radius * 1.85);
}

export function flange(bin: Bin, at: ScenePoint, axis: Vector3, radius: number): void {
  const out = axis.clone().normalize();
  bin.strut(GEAR.fitting, towards(at, out, -0.02), towards(at, out, 0.02), radius * 2.7, {
    sides: 18,
    capped: true,
  });
  bin.strut(GEAR.fitting, towards(at, out, -0.045), towards(at, out, 0.045), radius * 1.6, {
    sides: 14,
    capped: true,
  });
}
