import { Plane, Vector3 } from 'three';
import type { Intersection, WebGLRenderer } from 'three';
import type { CameraView, Point } from '../ids';
import { SHAFT, isShaftView } from '../model';

export type ClippedRenderer = Pick<WebGLRenderer, 'clippingPlanes'>;

export const PARKED_CLIP_Z = 1e6;
const KEEP_NEAR_SIDE = new Vector3(0, 0, -1);

export const SHAFT_CLIP_PLANE = new Plane(KEEP_NEAR_SIDE.clone(), PARKED_CLIP_Z);

export function farWallZ(distance: number): number {
  return distance + SHAFT.length;
}

export function shaftClipZ(view: CameraView, [, , z]: Point, distance: number): number {
  const wall = farWallZ(distance);
  return isShaftView(view) && z > wall ? wall : PARKED_CLIP_Z;
}

export function keepsShaftClipHit({ point }: Pick<Intersection, 'point'>): boolean {
  return SHAFT_CLIP_PLANE.distanceToPoint(point) >= 0;
}

export class ShaftClip {
  private readonly renderer: ClippedRenderer;
  private readonly previous: Plane[];

  constructor(renderer: ClippedRenderer) {
    this.renderer = renderer;
    this.previous = renderer.clippingPlanes;
    this.set(PARKED_CLIP_Z);
    renderer.clippingPlanes = [SHAFT_CLIP_PLANE];
  }

  set(keepBelowZ: number): boolean {
    if (SHAFT_CLIP_PLANE.constant === keepBelowZ) return false;
    SHAFT_CLIP_PLANE.constant = keepBelowZ;
    return true;
  }

  dispose(): void {
    this.set(PARKED_CLIP_Z);
    this.renderer.clippingPlanes = this.previous;
  }
}
