import { clamp, toRadians } from '@core/math';
import { G, LEAN_SHARE, MAX_LEAN_DEG, SWAY_DECAY_S, SWAY_DEG } from './constants';

export interface DescentProfile {
  start: number;
  speedAt(time: number): number;
  angleAt(time: number): number;
}

export interface Descent {
  heightAt(time: number): number;
  offsetAt(time: number): number;
}

export interface SideStep {
  max: number;
  start: number;
  end: number;
}

const TABLE_STEP_S = 0.01;
const DIFFERENCE_STEP_S = 0.01;
const MAX_LEAN = toRadians(MAX_LEAN_DEG);
const SWAY = toRadians(SWAY_DEG);

function slice(profile: DescentProfile, from: number, to: number): readonly [number, number] {
  const middle = (from + to) / 2;
  const weigh = (time: number, part: (angle: number) => number) =>
    profile.speedAt(time) * part(profile.angleAt(time));
  const simpson = (part: (angle: number) => number) =>
    ((weigh(from, part) + 4 * weigh(middle, part) + weigh(to, part)) / 6) * (to - from);
  return [simpson(Math.cos), simpson(Math.sin)];
}

function lookUp(table: readonly number[], time: number): number {
  if (time >= 0) return 0;
  const position = Math.min(-time / TABLE_STEP_S, table.length - 1);
  const index = Math.floor(position);
  const next = Math.min(index + 1, table.length - 1);
  return table[index] + (table[next] - table[index]) * (position - index);
}

export function integrateDescent(profile: DescentProfile): Descent {
  const count = Math.ceil(-profile.start / TABLE_STEP_S);
  const heights = [0];
  const offsets = [0];
  for (let step = 1; step <= count; step += 1) {
    const [down, across] = slice(profile, -step * TABLE_STEP_S, -(step - 1) * TABLE_STEP_S);
    heights.push(heights[step - 1] + down);
    offsets.push(offsets[step - 1] + across);
  }
  return {
    heightAt: (time) => lookUp(heights, time),
    offsetAt: (time) => lookUp(offsets, time),
  };
}

export function sideStepAngle(time: number, { max, start, end }: SideStep): number {
  if (time <= start || time >= end) return 0;
  return max * Math.sin((Math.PI * (time - start)) / (end - start)) ** 2;
}

function velocity(profile: DescentProfile, time: number): readonly [number, number] {
  const speed = profile.speedAt(time);
  const angle = profile.angleAt(time);
  return [-speed * Math.sin(angle), -speed * Math.cos(angle)];
}

export function thrustLean(profile: DescentProfile, time: number): number {
  const [afterX, afterY] = velocity(profile, time + DIFFERENCE_STEP_S);
  const [beforeX, beforeY] = velocity(profile, time - DIFFERENCE_STEP_S);
  const accelX = (afterX - beforeX) / (2 * DIFFERENCE_STEP_S);
  const accelY = (afterY - beforeY) / (2 * DIFFERENCE_STEP_S);
  return clamp(LEAN_SHARE * Math.atan2(-accelX, accelY + G), -MAX_LEAN, MAX_LEAN);
}

export function swayAt(sinceCatch: number, period: number): number {
  if (sinceCatch <= 0) return 0;
  return (
    SWAY * Math.exp(-sinceCatch / SWAY_DECAY_S) * Math.sin((2 * Math.PI * sinceCatch) / period)
  );
}
