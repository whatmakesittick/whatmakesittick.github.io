import type { CameraDistance, CameraRig } from '@core/scene/camera';
import type { ViewShot } from './cameraViews';

type Limits = Pick<ViewShot, 'distance' | 'maxPolarAngle'>;
type LimitedRig = Pick<CameraRig, 'camera' | 'controls' | 'setDistanceLimits'>;

const OPEN: Required<CameraDistance> = { min: 0, max: Infinity };

export class ViewLimits {
  private readonly rig: LimitedRig;
  private goal: Limits | null = null;
  private held = OPEN;

  constructor(rig: LimitedRig) {
    this.rig = rig;
  }

  closeOn(goal: Limits): void {
    this.goal = goal;
    this.held = OPEN;
    this.rig.controls.maxPolarAngle = Math.PI;
    this.update();
  }

  update(): void {
    if (!this.goal) return;
    const { distance, maxPolarAngle } = this.goal;
    const { controls } = this.rig;
    this.holdDistance(distance);
    controls.maxPolarAngle = Math.max(
      maxPolarAngle,
      Math.min(controls.maxPolarAngle, controls.getPolarAngle()),
    );
    const { min, max } = this.held;
    const closed =
      min === distance.min && max === distance.max && controls.maxPolarAngle === maxPolarAngle;
    if (closed) this.goal = null;
  }

  private holdDistance(goal: Required<CameraDistance>): void {
    const { camera, controls } = this.rig;
    const here = camera.position.distanceTo(controls.target);
    const min = Math.min(goal.min, Math.max(this.held.min, here));
    const max = Math.max(goal.max, Math.min(this.held.max, here));
    if (min === this.held.min && max === this.held.max) return;
    this.held = { min, max };
    this.rig.setDistanceLimits(this.held);
  }
}
