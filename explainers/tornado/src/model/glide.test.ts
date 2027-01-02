import { describe, expect, it } from 'vitest';
import type { Pose } from '../ids';
import { glideAt, planGlide } from './glide';
import { minus } from './pose';

const FAR: Pose = { position: [30_000, 140, 30_000], target: [4000, 6000, -2000], zoom: 1 };
const NEAR: Pose = { position: [2400, 3, 500], target: [0, 500, 0], zoom: 1 };
const INSIDE: Pose = { position: [-130, 42, 140], target: [-10, 700, 5], zoom: 0.5 };
const FLAT = () => 0;

function wayOf(from: Pose, to: Pose, landAt: (x: number, z: number) => number = FLAT) {
  const plan = planGlide(from, to, landAt);
  return Array.from({ length: 201 }, (_, step) => glideAt(plan, to, step / 200));
}

describe('the glide of the camera', () => {
  it('starts where the camera is and ends exactly at the goal', () => {
    const way = wayOf(FAR, NEAR);
    expect(way[0]).toBe(FAR);
    expect(way[200]).toBe(NEAR);
    expect(Math.hypot(...minus(way[1].position, FAR.position))).toBeLessThan(40);
  });

  it('comes closer all the time and changes its lens without a jump', () => {
    const way = wayOf(FAR, INSIDE);
    const distances = way.map(({ position, target }) => Math.hypot(...minus(position, target)));
    distances.slice(1).forEach((at, index) => expect(at).toBeLessThan(distances[index] * 1.01));
    way.slice(1).forEach(({ zoom }, index) => {
      expect(zoom).toBeLessThanOrEqual(way[index].zoom);
      expect(way[index].zoom - zoom).toBeLessThan(0.02);
    });
  });

  it('climbs over a hill in its way and stays level without one', () => {
    const west: Pose = { position: [-900, 4, 0], target: [0, 100, 0], zoom: 1 };
    const east: Pose = { position: [900, 4, 20], target: [1500, 100, 0], zoom: 1 };
    const hill = (x: number, z: number) => 60 * Math.exp(-((x / 200) ** 2 + (z / 900) ** 2));
    wayOf(west, east, hill).forEach(({ position: [x, y, z] }) =>
      expect(y).toBeGreaterThan(hill(x, z) + 0.9),
    );
    const high: Pose = { ...FAR, position: [2000, 9000, 42_000] };
    expect(planGlide({ ...FAR, position: [30_000, 9000, 30_000] }, high, FLAT).climb.heightM).toBe(
      0,
    );
  });

  it('meets a goal that moves on the way', () => {
    const plan = planGlide(FAR, NEAR, FLAT);
    const moved: Pose = { ...NEAR, target: [0, 640, 0] };
    expect(Math.hypot(...minus(glideAt(plan, moved, 0.999).target, moved.target))).toBeLessThan(1);
    expect(glideAt(plan, moved, 1)).toBe(moved);
  });
});
