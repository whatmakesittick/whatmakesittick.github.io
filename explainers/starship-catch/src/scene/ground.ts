import { Vector3 } from 'three';
import type { Object3D } from 'three';
import type { CameraRig } from '@core/scene/camera';
import type { CameraPose } from '@core/scene/frameBox';
import { MAX_POLAR_ANGLE, cameraPolarLimit } from '../model';

export type GuardedRig = Pick<CameraRig, 'camera' | 'controls' | 'onChange'>;

const UP = new Vector3(0, 1, 0);

export function liftAboveGround(pose: CameraPose): CameraPose {
  const offset = pose.position.clone().sub(pose.target);
  const distance = offset.length();
  const limit = cameraPolarLimit(pose.target.y, distance);
  const polar = offset.angleTo(UP);
  if (polar <= limit) return pose;
  const level = new Vector3(offset.x, 0, offset.z).normalize();
  const lifted = level
    .multiplyScalar(Math.sin(limit) * distance)
    .addScaledVector(UP, Math.cos(limit) * distance);
  return { position: pose.target.clone().add(lifted), target: pose.target.clone() };
}

export class GroundGuard {
  private readonly rig: GuardedRig;
  private readonly removeListener: () => void;
  private anchor: Object3D | null = null;
  private readonly anchorPosition = new Vector3();
  private anchorY = 0;
  private framing = false;

  constructor(rig: GuardedRig) {
    this.rig = rig;
    this.removeListener = rig.onChange(() => {
      if (!this.framing) this.limit(0);
    });
  }

  release(): void {
    this.framing = true;
    this.rig.controls.maxPolarAngle = MAX_POLAR_ANGLE;
  }

  track(anchor: Object3D | null): void {
    this.framing = false;
    this.anchor = anchor;
    this.anchorY = this.readAnchorY();
    this.limit(0);
  }

  update(): void {
    const anchorY = this.readAnchorY();
    const drop = this.anchor ? anchorY - this.anchorY : 0;
    this.anchorY = anchorY;
    this.limit(drop);
  }

  dispose(): void {
    this.removeListener();
  }

  private readAnchorY(): number {
    return this.anchor?.getWorldPosition(this.anchorPosition).y ?? 0;
  }

  private limit(pendingShift: number): void {
    const { camera, controls } = this.rig;
    const distance = camera.position.distanceTo(controls.target);
    controls.maxPolarAngle = cameraPolarLimit(controls.target.y + pendingShift, distance);
  }
}
