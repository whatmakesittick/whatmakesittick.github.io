import { clamp, toDegrees } from '@core/math';
import type { CameraRig } from '@core/scene/camera';
import { lensSlope } from '@core/scene/lens';
import type { SightId } from '../ids';
import { FIELD_DEG } from './framing';
import { azel, radiiAt } from './stage';

const HEIGHT_DEG = { min: -25, max: 86 } as const;
const LEAST_COSINE = 0.25;
const PRIMARY_BUTTON = 0;
const LOWEST_KM = 80;

interface Grip {
  readonly pointer: number;
  x: number;
  y: number;
}

export class ReaderHand {
  private readonly rig: CameraRig;
  private readonly surface: HTMLElement;
  private readonly onGrab: () => void;
  private sight: SightId | null = null;
  private grip: Grip | null = null;

  constructor(rig: CameraRig, surface: HTMLElement, onGrab: () => void) {
    this.rig = rig;
    this.surface = surface;
    this.onGrab = onGrab;
    rig.controls.addEventListener('start', onGrab);
    rig.controls.addEventListener('change', this.keepAboveTheGround);
    surface.addEventListener('pointerdown', this.grab);
    surface.addEventListener('pointermove', this.drag);
    surface.addEventListener('pointerup', this.letGo);
    surface.addEventListener('pointercancel', this.letGo);
  }

  use(sight: SightId): void {
    this.sight = sight;
    this.grip = null;
    this.rig.controls.enabled = sight !== 'ground';
  }

  dispose(): void {
    const { rig, surface } = this;
    rig.controls.removeEventListener('start', this.onGrab);
    rig.controls.removeEventListener('change', this.keepAboveTheGround);
    surface.removeEventListener('pointerdown', this.grab);
    surface.removeEventListener('pointermove', this.drag);
    surface.removeEventListener('pointerup', this.letGo);
    surface.removeEventListener('pointercancel', this.letGo);
  }

  private readonly grab = (event: PointerEvent): void => {
    if (this.sight !== 'ground' || this.grip || event.button !== PRIMARY_BUTTON) return;
    this.grip = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    this.surface.setPointerCapture(event.pointerId);
    this.onGrab();
  };

  private readonly drag = (event: PointerEvent): void => {
    const { grip } = this;
    if (!grip || event.pointerId !== grip.pointer) return;
    this.lookAside(event.clientX - grip.x, event.clientY - grip.y);
    grip.x = event.clientX;
    grip.y = event.clientY;
  };

  private readonly letGo = (event: PointerEvent): void => {
    if (event.pointerId === this.grip?.pointer) this.grip = null;
  };

  private lookAside(across: number, down: number): void {
    const { camera, controls } = this.rig;
    const away = controls.target.clone().sub(camera.position);
    const reach = away.length();
    const height = Math.asin(clamp(away.y / reach, -1, 1));
    const azimuth = Math.atan2(away.x, -away.z);
    const slope = (2 * lensSlope(FIELD_DEG)) / (this.surface.clientHeight * camera.zoom);
    const turn = (across * slope) / Math.max(Math.cos(height), LEAST_COSINE);
    const raised = clamp(toDegrees(height + down * slope), HEIGHT_DEG.min, HEIGHT_DEG.max);
    const target = azel(toDegrees(azimuth - turn), raised)
      .multiplyScalar(reach)
      .add(camera.position);
    this.rig.jumpTo({ position: camera.position.clone(), target });
  }

  private readonly keepAboveTheGround = (): void => {
    const { camera, controls } = this.rig;
    const lowest = radiiAt(LOWEST_KM);
    if (this.sight !== 'orbit' || camera.position.length() >= lowest) return;
    camera.position.setLength(lowest);
    camera.lookAt(controls.target);
  };
}
