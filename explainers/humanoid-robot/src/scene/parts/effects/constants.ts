import { CylinderGeometry } from 'three';
import type { Object3D } from 'three';
import { clamp, lerp, smoothstep } from '@core/math';
import type { MaterialFinish } from '@core/scene/materials';
import type { AssemblyState } from '../../../ids';

export const OVERLAY = { transparent: true, depthTest: false, depthWrite: false } as const;

const NEAR_M = 0.4;
const FAR_M = 6;
const QUIET_FROM_M = 1.8;
const QUIET_BY_M = 4.6;
const QUIET_SHARE = 0.55;
const SETTLED = 0.01;

export interface ViewScale {
  readonly size: number;
  readonly quiet: number;
}

export interface Effect {
  readonly object: Object3D;
  draw(view: ViewScale, state?: AssemblyState): void;
}

export function glowFinish(tone: string, emissiveIntensity: number, roughness: number) {
  return {
    color: tone,
    emissive: tone,
    emissiveIntensity,
    roughness,
    ...OVERLAY,
  } satisfies MaterialFinish;
}

export function unitShaft(sides: number): CylinderGeometry {
  return new CylinderGeometry(1, 1, 1, sides, 1, true).translate(0, 0.5, 0);
}

export function overlay<T extends Object3D>(object: T, renderOrder: number): T {
  object.renderOrder = renderOrder;
  object.frustumCulled = false;
  return object;
}

export function viewScale(cameraDistance: number): ViewScale {
  return {
    size: clamp(cameraDistance, NEAR_M, FAR_M),
    quiet: lerp(1, QUIET_SHARE, smoothstep(cameraDistance, QUIET_FROM_M, QUIET_BY_M)),
  };
}

export function sameScale(a: ViewScale, b: ViewScale): boolean {
  return Math.abs(a.size / b.size - 1) < SETTLED && Math.abs(a.quiet - b.quiet) < SETTLED;
}
