import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { CameraPose } from '@core/scene/frameBox';
import { HeightGlide } from './heightGlide';

const FRAME_S = 1 / 60;

function poseAt(distance: number, height = 0, turn = 0): CameraPose {
  const target = new Vector3(0, height, 0);
  const eye = new Vector3(Math.sin(turn), 0.2, Math.cos(turn)).normalize().multiplyScalar(distance);
  return { target, position: eye.add(target) };
}

function apart(a: CameraPose, b: CameraPose): number {
  return a.position.distanceTo(b.position) + a.target.distanceTo(b.target);
}

describe('starlink height glide', () => {
  it('stays exactly on a framing it starts from', () => {
    const glide = new HeightGlide(poseAt(47, 2), poseAt(47, 2));
    expect(glide.arrived).toBe(true);
    const next = poseAt(60, 3);
    expect(glide.towards(next, FRAME_S)).toBe(next);
  });

  it('eases in from where the camera is, without a jump', () => {
    const [from, to] = [poseAt(20, 1, 1), poseAt(400, 80)];
    const glide = new HeightGlide(from, to);
    expect(apart(glide.towards(to, 0), from)).toBeLessThan(1e-6);
    let before = from.position.distanceTo(from.target);
    for (let second = 0; second < 2; second += FRAME_S) {
      const { position, target } = glide.towards(to, FRAME_S);
      const distance = position.distanceTo(target);
      expect(distance).toBeGreaterThanOrEqual(before - 1e-9);
      before = distance;
    }
    expect(glide.arrived).toBe(true);
    expect(glide.towards(to, FRAME_S)).toBe(to);
  });

  it('takes the short way round', () => {
    const glide = new HeightGlide(poseAt(10, 0, 3), poseAt(10, 0, -3));
    const { position } = glide.towards(poseAt(10, 0, -3), 0.1);
    expect(position.z).toBeLessThan(-9);
  });
});
