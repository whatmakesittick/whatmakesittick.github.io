import type { CameraView, CutId, Point } from '../ids';
import { GRAVITY } from './constants';

export const KPA_PER_BAR = 100;
export const CAMERA_FLOOR = { machine: -4.2, face: -9.2, shaft: -8.2 } as const;
export const OPEN_HALF_MIN_X = 0.5;
export const FACE_OPEN_MIN_Z = 0.5;

export function toBar(kpa: number): number {
  return kpa / KPA_PER_BAR;
}

export function toTonnes(meganewtons: number): number {
  return (meganewtons * 1000) / GRAVITY;
}

export function rimSpeedKmh(rpm: number, diameter: number): number {
  return (Math.PI * diameter * rpm * MINUTES_PER_HOUR) / METRES_PER_KM;
}

export const SHAFT_FLOOR_MARGIN = 0.3;
const SHAFT_WALL_MARGIN = 0.6;
const SHAFT_RIM_BAND = 1.5;
const MINUTES_PER_HOUR = 60;
const METRES_PER_KM = 1000;

export interface ShaftBox {
  minX: number;
  maxX: number;
  floorY: number;
  groundY: number;
  nearZ: number;
}

export function clampMachineCamera(cut: CutId, [x, y, z]: Point): Point {
  const inFaceGap = cut === 'face' && z >= FACE_OPEN_MIN_Z;
  const floor = inFaceGap ? CAMERA_FLOOR.face : CAMERA_FLOOR.machine;
  const open = inFaceGap ? x : Math.max(x, OPEN_HALF_MIN_X);
  return [open, Math.max(y, floor), z];
}

export function clampShaftCamera(box: ShaftBox, [x, y, z]: Point): Point {
  const ground = box.groundY + SHAFT_FLOOR_MARGIN;
  const near = Math.max(z, box.nearZ + SHAFT_FLOOR_MARGIN);
  const overShaft = x > box.minX && x < box.maxX;
  if (overShaft) return [x, Math.max(y, box.floorY + SHAFT_FLOOR_MARGIN), near];
  if (y >= ground - SHAFT_RIM_BAND) return [x, Math.max(y, ground), near];
  const inside = Math.min(Math.max(x, box.minX + SHAFT_WALL_MARGIN), box.maxX - SHAFT_WALL_MARGIN);
  return [inside, Math.max(y, box.floorY + SHAFT_FLOOR_MARGIN), near];
}

export function isShaftView(view: CameraView): boolean {
  return view === 'shaftLow' || view === 'shaftTop';
}
