import type { Object3D } from 'three';
import type { RunReading } from '../../ids';
import { D_START } from '../../model/route';

export function worldZ(distance: number): number {
  return D_START - distance;
}

export function placeWorld(object: Object3D, run: RunReading): void {
  object.position.set(0, -run.axisY, -worldZ(run.distance));
}

export function placePortal(object: Object3D, run: RunReading): void {
  object.position.set(0, 0, run.distance);
}
