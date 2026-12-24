import { Euler, Vector3 } from 'three';
import { clamp, toRadians } from '@core/math';
import type { CameraPose } from '@core/scene/frameBox';
import type { Rect } from '@core/scene/labelLayout';
import type { FramingSlopes, ViewportSize } from '@core/scene/lens';
import type { AssemblyState } from '../ids';
import { heightAt } from '../model/flight';
import { burstReach } from '../model/regions';

export interface Disc {
  x: number;
  y: number;
  radius: number;
}

export type Corner = Pick<Rect, 'right' | 'bottom'>;

export const CLEAR_OF_THE_CARD_PX = 8;
export const LOOKS_UP = toRadians(10.5);

function largestRadius(across: number, down: number): number {
  const gap = CLEAR_OF_THE_CARD_PX;
  const inOneStrip = (Math.max(across, down) - gap) / 2;
  if (Math.min(across, down) <= inOneStrip) return inOneStrip;
  return across + down + gap - Math.sqrt(2 * (across + gap) * (down + gap));
}

function clearance(radius: number, otherWay: number): number {
  const reach = radius + CLEAR_OF_THE_CARD_PX;
  return Math.sqrt(Math.max(reach ** 2 - Math.max(otherWay, 0) ** 2, 0));
}

export function discBeside({ width, height, safe }: ViewportSize, card: Corner): Disc {
  const right = width - safe.right;
  const bottom = height - safe.bottom;
  const middle = { x: (safe.left + right) / 2, y: (safe.top + bottom) / 2 };
  const beside = largestRadius(right - card.right, bottom - card.bottom);
  const radius = Math.min(right - middle.x, bottom - middle.y, beside > 0 ? beside : Infinity);
  const [farX, farY] = [right - radius, bottom - radius];
  return {
    x: clamp(card.right + clearance(radius, farY - card.bottom), middle.x, farX),
    y: clamp(card.bottom + clearance(radius, farX - card.right), middle.y, farY),
    radius,
  };
}

function throughTheLens(disc: Disc, size: ViewportSize, { vertical }: FramingSlopes): Disc {
  const { width, height, safe } = size;
  const x = (safe.left + width - safe.right) / 2;
  const y = (safe.top + height - safe.bottom) / 2;
  const slope = vertical / (height - safe.bottom - y);
  return { x: (disc.x - x) * slope, y: (disc.y - y) * slope, radius: disc.radius * slope };
}

function poseWithBallIn(disc: Disc, centre: Vector3, radius: number): CameraPose {
  const away = Math.hypot(disc.x, disc.y);
  const [near, far] = [Math.atan(away - disc.radius), Math.atan(away + disc.radius)];
  const aside = Math.tan((far + near) / 2);
  const share = away > 0 ? aside / away : 0;
  const [x, y] = [disc.x * share, disc.y * share];
  const depth = radius / Math.sin((far - near) / 2) / Math.hypot(1, aside);
  const yaw = Math.atan2(x, Math.cos(LOOKS_UP) + y * Math.sin(LOOKS_UP));
  const look = new Euler(LOOKS_UP, yaw, 0, 'YXZ');
  const toCentre = new Vector3(x, -y, -1).multiplyScalar(depth).applyEuler(look);
  const position = centre.clone().sub(toCentre);
  const target = new Vector3(0, 0, -depth).applyEuler(look).add(position);
  return { position, target };
}

export function poseBesideCard(
  { packing, fuse }: Pick<AssemblyState, 'packing' | 'fuse'>,
  size: ViewportSize,
  slopes: FramingSlopes,
  card: Corner,
): CameraPose {
  const { radius, y } = burstReach(packing);
  const disc = throughTheLens(discBeside(size, card), size, slopes);
  return poseWithBallIn(disc, new Vector3(0, heightAt(fuse) + y, 0), radius);
}
