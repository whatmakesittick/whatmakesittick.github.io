import { MOUSE, TOUCH, Vector3 } from 'three';
import { clamp, toDegrees } from '@core/math';
import { lensSlope } from '@core/scene/lens';
import type { CameraRig } from '@core/scene/camera';
import type { CameraView } from '../ids';
import { FIELD_DEG } from './framing';
import { azel } from './stage';

export type HandId = 'orbit' | 'look' | 'slide' | 'none';

const HEIGHT_DEG = { min: -20, max: 80 } as const;
const PICTURE_REACH = 1.5;
const LEAST_COSINE = 0.25;
const PRIMARY_BUTTON = 0;

const ORBIT = {
  mouse: { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN },
  touches: { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN },
} as const;
const SLIDE = {
  mouse: { LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN },
  touches: { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_PAN },
} as const;

export function handFor(view: CameraView): HandId {
  if (view === 'horizon') return 'look';
  if (view === 'floor') return 'none';
  return view === 'disc' || view === 'edge' || view === 'crown' ? 'slide' : 'orbit';
}

interface Grip {
  readonly pointer: number;
  x: number;
  y: number;
}

export class ReaderHand {
  private readonly rig: CameraRig;
  private readonly onGrab: () => void;
  private readonly surface: HTMLElement;
  private hand: HandId = 'orbit';
  private grip: Grip | null = null;

  constructor(rig: CameraRig, surface: HTMLElement, onGrab: () => void) {
    this.rig = rig;
    this.surface = surface;
    this.onGrab = onGrab;
    rig.controls.addEventListener('start', onGrab);
    rig.controls.addEventListener('change', this.keepPictureNear);
    surface.addEventListener('pointerdown', this.grab);
    surface.addEventListener('pointermove', this.drag);
    surface.addEventListener('pointerup', this.letGo);
    surface.addEventListener('pointercancel', this.letGo);
  }

  use(view: CameraView): void {
    const hand = handFor(view);
    if (hand === this.hand) return;
    this.hand = hand;
    this.grip = null;
    const { controls } = this.rig;
    const { mouse, touches } = hand === 'slide' ? SLIDE : ORBIT;
    controls.enabled = hand === 'orbit' || hand === 'slide';
    controls.enableRotate = hand === 'orbit';
    controls.mouseButtons = { ...mouse };
    controls.touches = { ...touches };
  }

  dispose(): void {
    const { rig, surface } = this;
    rig.controls.removeEventListener('start', this.onGrab);
    rig.controls.removeEventListener('change', this.keepPictureNear);
    surface.removeEventListener('pointerdown', this.grab);
    surface.removeEventListener('pointermove', this.drag);
    surface.removeEventListener('pointerup', this.letGo);
    surface.removeEventListener('pointercancel', this.letGo);
  }

  private readonly grab = (event: PointerEvent): void => {
    if (this.hand !== 'look' || this.grip || event.button !== PRIMARY_BUTTON) return;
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

  private readonly keepPictureNear = (): void => {
    if (this.hand !== 'slide') return;
    const { camera, controls } = this.rig;
    const { target } = controls;
    const away = Math.hypot(target.x, target.y);
    if (away <= PICTURE_REACH) return;
    const back = new Vector3(target.x, target.y, 0).multiplyScalar(PICTURE_REACH / away - 1);
    target.add(back);
    camera.position.add(back);
  };
}
