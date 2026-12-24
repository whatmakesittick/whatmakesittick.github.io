import type { AirId, BurstConditions, Point, Star } from '../ids';
import { OUTER } from './geometry';

export const GRAVITY = 9.81;
export const OUTER_SPEED = 100;
export const OUTER_BURN = 2.4;
export const OUTER_DRAG = 0.018;
export const SHRINK_LOSS = 0.166;
export const SHAPE_TIME = 1.6;
export const CHANGE_SHARE = 0.58;
export const SINK = { metres: 3, power: 1.3 } as const;

const OVERTIME = 1.1;
const ORIGIN: Point = [0, 0, 0];

export function starDrag(size: number): number {
  return (OUTER_DRAG * OUTER.size) / size;
}

export function starBurn(size: number): number {
  return (OUTER_BURN * size) / OUTER.size;
}

function burningAge(size: number, age: number): number {
  return Math.min(Math.max(age, 0), starBurn(size) * OVERTIME);
}

function shrinkFactor(size: number, age: number): number {
  return 1 - (SHRINK_LOSS * age) / starBurn(size);
}

export function reach(speed: number, size: number, age: number): number {
  const time = burningAge(size, age);
  const drag = starDrag(size);
  return (Math.log(1 + drag * speed * time) / drag) * shrinkFactor(size, time);
}

export const SHAPE_REACH = reach(OUTER_SPEED, OUTER.size, SHAPE_TIME);

export function launchSpeed(place: Point, size: number): number {
  const drag = starDrag(size);
  const wanted = (SHAPE_REACH * Math.hypot(...place)) / OUTER.orbit;
  const unshrunk = wanted / shrinkFactor(size, SHAPE_TIME);
  return (Math.exp(drag * unshrunk) - 1) / (drag * SHAPE_TIME);
}

export function sink(age: number, air: AirId): number {
  const time = Math.max(age, 0);
  return air === 'on' ? SINK.metres * time ** SINK.power : (GRAVITY * time * time) / 2;
}

export function speedAfter(speed: number, size: number, age: number, air: AirId): number {
  if (air === 'off') return speed;
  const time = burningAge(size, age);
  const drag = starDrag(size);
  const slowed = (speed / (1 + drag * speed * time)) * shrinkFactor(size, time);
  return slowed - (Math.log(1 + drag * speed * time) / drag) * (SHRINK_LOSS / starBurn(size));
}

export function starPosition(
  { direction, speed, size }: Pick<Star, 'direction' | 'speed' | 'size'>,
  age: number,
  { shellSpeed, air }: BurstConditions,
): Point {
  const across = direction[0] * speed;
  const up = direction[1] * speed + shellSpeed;
  const towards = direction[2] * speed;
  const total = Math.hypot(across, up, towards);
  if (total === 0) return ORIGIN;
  const distance = air === 'on' ? reach(total, size, age) : total * Math.max(age, 0);
  const share = distance / total;
  return [across * share, up * share - sink(age, air), towards * share];
}
