import { describe, expect, it } from 'vitest';
import type { CameraPose } from '@core/scene/frameBox';
import { CAMERA_VIEW_IDS } from '../ids';
import type { AnchorId, CameraView, Point } from '../ids';
import { cameraViews, fitDistance, followPose, FOLLOW_VIEWS } from './cameraViews';

const SLOPES = { vertical: 0.29, horizontal: 0.35 };
const BOARD_POINT: Point = [140, 3.2, 0];
const MOTOR_POINT: Point = [140.4, 2.2, 0.8];

const anchor = (id: AnchorId): Point => (id === 'board' ? BOARD_POINT : MOTOR_POINT);

function poseOf(view: CameraView): CameraPose {
  const pose = followPose(view, anchor, SLOPES);
  if (!pose) throw new Error(`No pose for ${view}`);
  return pose;
}

describe('camera views', () => {
  it('follows the board in every view, inside the zoom limits', () => {
    const views = cameraViews(anchor);
    CAMERA_VIEW_IDS.forEach((view) => {
      expect(views[view].follow).toBe('position');
      const pose = poseOf(view);
      const distance = pose.position.distanceTo(pose.target);
      expect(distance).toBeGreaterThanOrEqual(FOLLOW_VIEWS[view].distance.min);
      expect(distance).toBeLessThanOrEqual(FOLLOW_VIEWS[view].distance.max);
    });
  });

  it('chases from behind on the toe side, with the cliff behind the board', () => {
    const pose = poseOf('gorgeChase');
    expect(pose.position.z).toBeGreaterThan(BOARD_POINT[2]);
    expect(pose.position.x).toBeLessThan(BOARD_POINT[0]);
  });

  it('aims just above the side motors and the low view under the centre of mass', () => {
    const [x, y, z] = poseOf('motorClose').target.toArray();
    expect([x, z]).toEqual([MOTOR_POINT[0], MOTOR_POINT[2]]);
    expect(y - MOTOR_POINT[1]).toBeCloseTo(0.45, 5);
    expect(poseOf('liftLow').target.y).toBeCloseTo(2.6, 5);
    expect(FOLLOW_VIEWS.failureClose.anchor).toBe('stoppedMotor');
  });

  it('fits a size to the narrower slope', () => {
    expect(fitDistance(2, SLOPES)).toBeCloseTo(1 / 0.29, 5);
  });

  it('gives no pose before the board exists', () => {
    expect(cameraViews(() => null).boardWide.pose(SLOPES)).toBeNull();
  });
});
