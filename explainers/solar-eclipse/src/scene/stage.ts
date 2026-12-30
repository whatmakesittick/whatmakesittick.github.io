import { Matrix4, Vector3 } from 'three';
import type { Object3D } from 'three';
import { toRadians } from '@core/math';
import type { Axes, SpaceReading, Vec3 } from '../ids';
import { drawnDistance } from '../model';

const BASIS = new Matrix4();

export function vectorOf([x, y, z]: Vec3): Vector3 {
  return new Vector3(x, y, z);
}

function turn(object: Object3D, x: Vector3, y: Vector3, z: Vector3): void {
  object.quaternion.setFromRotationMatrix(BASIS.makeBasis(x, y, z));
}

export function turnEarth(object: Object3D, { prime, pole, east90 }: Axes): void {
  turn(object, vectorOf(prime), vectorOf(pole), vectorOf(east90).negate());
}

export function turnMoon(object: Object3D, moon: Vec3, { pole }: Axes): void {
  const near = vectorOf(moon).negate().normalize();
  const west = new Vector3().crossVectors(near, vectorOf(pole)).normalize();
  turn(object, near, new Vector3().crossVectors(west, near), west);
}

export function moonOnStage({ moon }: SpaceReading, shareTrue: number): Vec3 {
  return [moon.x, moon.y, drawnDistance(moon.distance, shareTrue)];
}

export function azel(azimuthDeg: number, altitudeDeg: number): Vector3 {
  const [turnAngle, height] = [toRadians(azimuthDeg), toRadians(altitudeDeg)];
  return new Vector3(
    Math.sin(turnAngle) * Math.cos(height),
    Math.sin(height),
    -Math.cos(turnAngle) * Math.cos(height),
  );
}
