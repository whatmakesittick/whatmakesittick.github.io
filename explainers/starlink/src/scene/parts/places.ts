import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Object3D } from 'three';
import type { Place, Point, RouteId, SatellitePick } from '../../ids';
import { satelliteAt } from '../../model/constellation';
import { BOAT_AT } from '../../model/layout';
import { EARTH_RADIUS, ORBIT_HEIGHT_KM, directionOf, worldPoint } from '../../model/scale';
import { LINE_LIFT } from '../constants';

export const EARTH_MIDDLE = new Vector3(0, -EARTH_RADIUS, 0);

const UP = new Vector3(0, 1, 0);
const LONG_AXIS: Point = [0.86, 0.1, 0.48];
const PANEL_NORMAL: Point = [-0.45, 0.55, 0.7];

export function vector(point: Point): Vector3 {
  return new Vector3(...point);
}

export function attitude(longAxis: Point, normal: Point): Quaternion {
  const up = vector(normal).normalize();
  const along = vector(longAxis);
  along.addScaledVector(up, -along.dot(up)).normalize();
  const side = new Vector3().crossVectors(along, up);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(along, up, side));
}

export const FIXED_ATTITUDE = attitude(LONG_AXIS, PANEL_NORMAL);

export function satellitePlace(pick: SatellitePick, skySeconds: number, route: RouteId): Vector3 {
  return vector(worldPoint(satelliteAt(pick, skySeconds), ORBIT_HEIGHT_KM, BOAT_AT[route]));
}

export function groundPlace(place: Place, route: RouteId, heightKm = 0): Vector3 {
  return vector(worldPoint(directionOf(place), heightKm, BOAT_AT[route]));
}

export function standOn(object: Object3D, place: Place, lift = 0): void {
  const outward = vector(directionOf(place));
  object.position.copy(outward).multiplyScalar(EARTH_RADIUS + lift);
  object.quaternion.setFromUnitVectors(UP, outward);
}

export class GroundArc {
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly side = new Vector3();
  private angle = 0;

  aim(from: Vector3, to: Vector3): this {
    this.from.subVectors(from, EARTH_MIDDLE).normalize();
    this.to.subVectors(to, EARTH_MIDDLE).normalize();
    this.angle = this.from.angleTo(this.to);
    this.side.crossVectors(this.from, this.to).normalize();
    return this;
  }

  at(share: number, height: number, bend: number, into: Vector3): Vector3 {
    const sine = Math.sin(this.angle);
    into
      .copy(this.from)
      .multiplyScalar(Math.sin((1 - share) * this.angle) / sine)
      .addScaledVector(this.to, Math.sin(share * this.angle) / sine)
      .addScaledVector(this.side, bend)
      .normalize();
    return into.multiplyScalar(EARTH_RADIUS + height).add(EARTH_MIDDLE);
  }

  get length(): number {
    return this.angle * EARTH_RADIUS;
  }
}

export const GROUND_LINE = LINE_LIFT + 0.04;
