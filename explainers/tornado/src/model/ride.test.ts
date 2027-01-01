import { describe, expect, it } from 'vitest';
import { toDegrees, toRadians } from '@core/math';
import { lensSlope } from '@core/scene/lens';
import type { LandAt, Point, Pose } from '../ids';
import { RIDE_STAGE_IDS } from '../ids';
import { OPENING, assemblyStateOf } from './assemblyState';
import { REST_UNITS } from './clock';
import { funnelAxisAt } from './funnel';
import { landCeilingM } from './layout';
import { CAMERA, dot, minus, unit } from './pose';
import { RIDE_TOTAL_S, ridePose, rideReading, rideStageAt } from './ride';
import { planDistance } from './scale';
import { viewPose } from './views';

const SCENE = assemblyStateOf(OPENING, REST_UNITS.storm);
const SLOPE = lensSlope(CAMERA.fov);
const STAGES = {
  phone: { horizontal: SLOPE * 0.84, vertical: SLOPE * 0.71 },
  desktop: { horizontal: SLOPE * 0.67, vertical: SLOPE * 0.84 },
} as const;
const FRAME_S = 1 / 60;
const FLAT: LandAt = () => 0;
const HIGHEST: LandAt = landCeilingM;
const LEAST_CLEAR_M = 2.3;
const FASTEST_TURN_DEG_S = 125;

const TIMES = Array.from({ length: Math.ceil(RIDE_TOTAL_S / FRAME_S) + 2 }, (_, i) => i * FRAME_S);

function endOn(stage: keyof typeof STAGES, landAt: LandAt): Pose {
  return viewPose(SCENE, STAGES[stage], landAt);
}

function posesOn(stage: keyof typeof STAGES, landAt: LandAt = FLAT): readonly Pose[] {
  const end = endOn(stage, landAt);
  return TIMES.map((seconds) => ridePose(seconds, SCENE, end, landAt));
}

function aheadOf({ position, target }: Pose): Point {
  return unit(minus(target, position));
}

describe.each(['phone', 'desktop'] as const)('the opening ride on a %s', (stage) => {
  it('ends exactly in the camera of the first chapter and comes to rest there', () => {
    const end = endOn(stage, FLAT);
    expect(ridePose(RIDE_TOTAL_S, SCENE, end, FLAT)).toBe(end);
    const last = ridePose(RIDE_TOTAL_S - FRAME_S, SCENE, end, FLAT);
    expect(Math.hypot(...minus(last.position, end.position))).toBeLessThan(5);
    expect(Math.hypot(...minus(last.target, end.target))).toBeLessThan(60);
    expect(Math.abs(last.zoom - end.zoom)).toBeLessThan(0.002);
  });

  it.each([
    ['flat land', FLAT],
    ['the highest land allowed', HIGHEST],
  ])('never goes through %s', (_name, landAt) => {
    posesOn(stage, landAt).forEach(({ position: [x, y, z] }) =>
      expect(y - landAt(x, z)).toBeGreaterThan(LEAST_CLEAR_M),
    );
  });

  it('never jumps and never turns too fast', () => {
    const poses = posesOn(stage);
    poses.slice(1).forEach((pose, at) => {
      const before = poses[at];
      const moved = Math.hypot(...minus(pose.position, before.position));
      const room = Math.max(before.position[1], Math.hypot(...minus(pose.target, pose.position)));
      expect(moved, `step ${TIMES[at]}`).toBeLessThan(Math.max(room, 220) * 0.12);
      const turned = toDegrees(Math.acos(Math.min(1, dot(aheadOf(pose), aheadOf(before)))));
      expect(turned / FRAME_S, `turn ${TIMES[at]}`).toBeLessThan(FASTEST_TURN_DEG_S);
    });
  });

  it('keeps its head up, so that the picture never rolls over', () => {
    posesOn(stage).forEach((pose) =>
      expect(Math.abs(aheadOf(pose)[1])).toBeLessThan(Math.sin(toRadians(87))),
    );
  });
});

describe('the way of the ride', () => {
  const poses = posesOn('desktop');
  const awayAt = (seconds: number) => {
    const { position } = poses[Math.round(seconds / FRAME_S)];
    return planDistance(
      [position[0], position[2]],
      funnelAxisAt(SCENE.tornado, SCENE.storm.baseM, position[1]),
    );
  };

  it('passes every stage in order', () => {
    const stages = TIMES.map(rideStageAt);
    expect([...new Set(stages)]).toEqual([...RIDE_STAGE_IDS]);
  });

  it('skims the grass, goes once round the funnel and ends in its middle', () => {
    expect(poses[0].position[1]).toBeLessThan(5);
    expect(awayAt(0)).toBeGreaterThan(1400);
    const turned = TIMES.filter((seconds) => seconds > 2.6 && seconds < 6.3).reduce(
      (sum, _, at, times) => {
        const angle = (seconds: number) => {
          const { position } = poses[Math.round(seconds / FRAME_S)];
          const [x, z] = funnelAxisAt(SCENE.tornado, SCENE.storm.baseM, position[1]);
          return Math.atan2(-(position[2] - z), position[0] - x);
        };
        if (at === 0) return 0;
        const step = angle(times[at]) - angle(times[at - 1]);
        return sum + Math.atan2(Math.sin(step), Math.cos(step));
      },
      0,
    );
    expect(toDegrees(turned)).toBeGreaterThan(330);
    expect(awayAt(7.1)).toBeLessThan(10);
  });

  it('leaves the storm at its top and looks back at it', () => {
    const top = poses[Math.round(9.6 / FRAME_S)];
    expect(top.position[1]).toBeGreaterThan(SCENE.storm.topM);
    const late = poses[Math.round(11.4 / FRAME_S)];
    expect(aheadOf(late)[1]).toBeLessThan(0);
  });

  it('tells height and wind on the way', () => {
    const at = Math.round(4 / FRAME_S);
    const { stage, heightM, windMs } = rideReading(4, poses[at], SCENE);
    expect(stage).toBe('round');
    expect(heightM).toBeGreaterThan(50);
    expect(windMs).toBeGreaterThan(50);
    expect(rideReading(7.3, poses[Math.round(7.3 / FRAME_S)], SCENE).windMs).toBeLessThan(15);
  });
});
