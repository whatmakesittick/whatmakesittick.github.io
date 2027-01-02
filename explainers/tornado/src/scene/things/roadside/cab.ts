import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp, lerp } from '@core/math';
import type { Point } from '../../../ids';

const BELT_M = 1.165;
const ROOF_M = 1.73;
const LOW = { half: 0.882, front: 1.06, rear: -1.04 } as const;
const HIGH = { half: 0.735, front: 0.4, rear: -0.93 } as const;
const PLAN: readonly (readonly [out: number, from: 'front' | 'rear', back: number])[] = [
  [0, 'front', 0],
  [0.45, 'front', 0.022],
  [0.84, 'front', 0.085],
  [0.965, 'front', 0.15],
  [1, 'front', 0.27],
  [1.008, 'front', 1.0],
  [1, 'rear', 0.2],
  [0.985, 'rear', 0.075],
  [0.9, 'rear', 0.012],
  [0.5, 'rear', -0.012],
  [0, 'rear', -0.018],
];

export const CAB = {
  cowlM: 1.0,
  longest: PLAN.length - 1,
  roofMiddleM: -0.27,
  roof: [
    [1, 0],
    [0.985, 0.032],
    [0.955, 0.064],
    [0.91, 0.091],
    [0.83, 0.116],
    [0.62, 0.14],
    [0.3, 0.152],
    [0, 0.155],
  ] as readonly (readonly [share: number, upM: number])[],
} as const;

function planAt(high: number): CatmullRomCurve3 {
  const half = lerp(LOW.half, HIGH.half, high);
  const [front, rear] = [lerp(LOW.front, HIGH.front, high), lerp(LOW.rear, HIGH.rear, high)];
  return new CatmullRomCurve3(
    PLAN.map(([out, from, back]) => {
      const shortened = lerp(1, 0.86, high);
      const z = from === 'front' ? front - back * shortened : rear + back * shortened;
      return new Vector3(out * half, 0, z);
    }),
  );
}

const BISECTIONS = 14;
const PLANS = new Map<number, CatmullRomCurve3>();

export function cabPoint(along: number, high: number, offM = 0): Point {
  const key = Math.round(high * 1000);
  const plan = PLANS.get(key) ?? planAt(high);
  PLANS.set(key, plan);
  const share = clamp(Math.abs(along) / CAB.longest, 0, 1);
  const spot = plan.getPoint(share);
  const way = plan.getTangent(share);
  const side = Math.sign(along || 1);
  const x = Math.max(0, spot.x - way.z * offM);
  return [side * x, lerp(BELT_M, ROOF_M, high) + offM * 0.3, spot.z + way.x * offM];
}

export function cabAlongZ(z: number, high: number): number {
  let [low, top] = [2, CAB.longest - 2];
  for (let step = 0; step < BISECTIONS; step += 1) {
    const middle = (low + top) / 2;
    if (cabPoint(middle, high)[2] > z) low = middle;
    else top = middle;
  }
  return (low + top) / 2;
}
