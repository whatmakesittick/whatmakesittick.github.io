import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS } from '../ids';
import type { AnchorId, ChaseTarget, Point } from '../ids';
import { cameraViews, fitDistance, followPose, FOLLOW_VIEWS } from './cameraViews';
import type { FollowSources } from './cameraViews';

const SLOPES = { vertical: 0.29, horizontal: 0.35 };
const CHASE: ChaseTarget = { position: [140, 3.2, 0], heading: 0, pitch: 0, roll: 0, span: 3 };
const MOTOR_POINT: Point = [140.4, 2.2, 0.8];

const SOURCES: FollowSources = {
  chase: () => CHASE,
  anchor: (id: AnchorId) => (id === 'board' ? CHASE.position : MOTOR_POINT),
};

describe('camera views', () => {
  it('follows the board in every view, inside the zoom limits', () => {
    const views = cameraViews(SOURCES);
    CAMERA_VIEW_IDS.forEach((view) => {
      const spec = views[view];
      expect(spec.follow).toBe('position');
      const pose = followPose(view, CHASE, SOURCES, SLOPES);
      const distance = pose.position.distanceTo(pose.target);
      expect(distance).toBeGreaterThanOrEqual(FOLLOW_VIEWS[view].distance.min);
      expect(distance).toBeLessThanOrEqual(FOLLOW_VIEWS[view].distance.max);
    });
  });

  it('chases from behind on the toe side, with the cliff behind the board', () => {
    const pose = followPose('gorgeChase', CHASE, SOURCES, SLOPES);
    expect(pose.position.z).toBeGreaterThan(CHASE.position[2]);
    expect(pose.position.x).toBeLessThan(CHASE.position[0]);
  });

  it('aims just above the side motors and the low view under the centre of mass', () => {
    const [x, y, z] = followPose('motorClose', CHASE, SOURCES, SLOPES).target.toArray();
    expect([x, z]).toEqual([MOTOR_POINT[0], MOTOR_POINT[2]]);
    expect(y - MOTOR_POINT[1]).toBeCloseTo(0.45, 5);
    expect(followPose('liftLow', CHASE, SOURCES, SLOPES).target.y).toBeCloseTo(2.6, 5);
    expect(FOLLOW_VIEWS.failureClose.anchor).toBe('stoppedMotor');
  });

  it('fits a size to the narrower slope', () => {
    expect(fitDistance(2, SLOPES)).toBeCloseTo(1 / 0.29, 5);
  });

  it('gives no pose before the board exists', () => {
    const views = cameraViews({ chase: () => null, anchor: () => null });
    const spec = views.boardWide;
    expect('pose' in spec && spec.pose(SLOPES)).toBeNull();
  });
});
