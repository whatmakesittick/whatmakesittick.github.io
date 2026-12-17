import { Vector3 } from 'three';
import type { Plane } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { SHAFT } from '../model';
import {
  PARKED_CLIP_Z,
  SHAFT_CLIP_PLANE,
  ShaftClip,
  farWallZ,
  keepsShaftClipHit,
  shaftClipZ,
} from './shaftClip';

const DISTANCE = 1.2;
const BEHIND_WALL_M = 20;
const WALL_Z = DISTANCE + SHAFT.length;

function renderer() {
  return { clippingPlanes: [] as Plane[] };
}

describe('shaft clip plane', () => {
  afterEach(() => {
    SHAFT_CLIP_PLANE.constant = PARKED_CLIP_Z;
  });

  it('puts the plane on the inner face of the far wall', () => {
    expect(farWallZ(DISTANCE)).toBe(WALL_Z);
  });

  it('clips only a shaft camera that sits behind the far wall', () => {
    const behind = [5, -6, WALL_Z + BEHIND_WALL_M] as const;
    const inside = [5, -6, WALL_Z - 1] as const;
    expect(shaftClipZ('shaftLow', behind, DISTANCE)).toBe(WALL_Z);
    expect(shaftClipZ('shaftTop', behind, DISTANCE)).toBe(WALL_Z);
    expect(shaftClipZ('shaftLow', inside, DISTANCE)).toBe(PARKED_CLIP_Z);
    expect(shaftClipZ('faceFront', behind, DISTANCE)).toBe(PARKED_CLIP_Z);
  });

  it('keeps the shaft side of the plane and drops the ground behind it', () => {
    SHAFT_CLIP_PLANE.constant = WALL_Z;
    expect(keepsShaftClipHit({ point: new Vector3(0, 0, WALL_Z - 1) })).toBe(true);
    expect(keepsShaftClipHit({ point: new Vector3(0, 0, WALL_Z + 1) })).toBe(false);
    SHAFT_CLIP_PLANE.constant = PARKED_CLIP_Z;
    expect(keepsShaftClipHit({ point: new Vector3(0, 0, WALL_Z + 1) })).toBe(true);
  });

  it('holds one plane on the renderer and restores the old list', () => {
    const target = renderer();
    const before = target.clippingPlanes;
    const clip = new ShaftClip(target);
    expect(target.clippingPlanes).toEqual([SHAFT_CLIP_PLANE]);
    expect(clip.set(WALL_Z)).toBe(true);
    expect(clip.set(WALL_Z)).toBe(false);
    expect(target.clippingPlanes).toHaveLength(1);
    clip.dispose();
    expect(target.clippingPlanes).toBe(before);
    expect(SHAFT_CLIP_PLANE.constant).toBe(PARKED_CLIP_Z);
  });
});
