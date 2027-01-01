import { clamp, toDegrees, toRadians } from '@core/math';
import type { CameraRig } from '@core/scene/camera';
import { lensSlope } from '@core/scene/lens';
import type { Point, Pose } from '../ids';
import { CAMERA, minus } from '../model/pose';
import { distanceOf, plus } from './framing';

const HEIGHT_DEG = { min: 12, max: 87 } as const;
const LEAST_COSINE = 0.3;
const PRIMARY_BUTTON = 0;

interface Grip {
  readonly pointer: number;
  x: number;
  y: number;
}

export interface Turn {
  readonly across: number;
  readonly down: number;
}

export function turnedOnTheSpot(pose: Pose, { across, down }: Turn): Pose {
  const reach = distanceOf(pose);
  const [x, y, z] = minus(pose.target, pose.position);
  const height = Math.asin(clamp(y / reach, -1, 1));
  const azimuth = Math.atan2(x, -z) - across / Math.max(Math.cos(height), LEAST_COSINE);
  const raised = toRadians(clamp(toDegrees(height + down), HEIGHT_DEG.min, HEIGHT_DEG.max));
  const flat = Math.cos(raised) * reach;
  const ahead: Point = [
    Math.sin(azimuth) * flat,
    Math.sin(raised) * reach,
    -Math.cos(azimuth) * flat,
  ];
  return { ...pose, target: plus(pose.position, ahead) };
}

export class LookAround {
  private readonly rig: CameraRig;
  private readonly surface: HTMLElement;
  private readonly onTurn: (turn: Turn) => void;
  private grip: Grip | null = null;
  private on = false;

  constructor(rig: CameraRig, surface: HTMLElement, onTurn: (turn: Turn) => void) {
    this.rig = rig;
    this.surface = surface;
    this.onTurn = onTurn;
    surface.addEventListener('pointerdown', this.grab);
    surface.addEventListener('pointermove', this.drag);
    surface.addEventListener('pointerup', this.letGo);
    surface.addEventListener('pointercancel', this.letGo);
  }

  use(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    this.grip = null;
    this.rig.controls.enabled = !on;
  }

  dispose(): void {
    const { surface } = this;
    this.use(false);
    surface.removeEventListener('pointerdown', this.grab);
    surface.removeEventListener('pointermove', this.drag);
    surface.removeEventListener('pointerup', this.letGo);
    surface.removeEventListener('pointercancel', this.letGo);
  }

  private readonly grab = (event: PointerEvent): void => {
    if (!this.on || this.grip || event.button !== PRIMARY_BUTTON) return;
    this.grip = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    this.surface.setPointerCapture(event.pointerId);
  };

  private readonly drag = (event: PointerEvent): void => {
    const { grip } = this;
    if (!grip || event.pointerId !== grip.pointer) return;
    const { zoom } = this.rig.camera;
    const slope = (2 * lensSlope(CAMERA.fov)) / (this.surface.clientHeight * zoom);
    this.onTurn({
      across: (event.clientX - grip.x) * slope,
      down: (event.clientY - grip.y) * slope,
    });
    grip.x = event.clientX;
    grip.y = event.clientY;
  };

  private readonly letGo = (event: PointerEvent): void => {
    if (event.pointerId === this.grip?.pointer) this.grip = null;
  };
}
