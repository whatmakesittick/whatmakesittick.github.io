import { clamp, lerp, smoothstep } from '@core/math';
import type { PodSpec } from '../../../model/layout';
import { INBOARD_NACELLE, MOTOR_UNIT } from '../../../model/layout';
import { NACELLE_FRONT_FROM_JOINT_M } from '../../../model/linkage';
import { NACELLE } from './constants';

export interface PodShape {
  readonly ringBack: number;
  readonly ringRadius: number;
  readonly lipRadius: number;
  readonly radius: number;
  readonly widestAt: number;
  readonly tail: number;
  readonly tailPower: number;
  readonly tailRound: number;
  readonly seam: number;
  readonly spinnerRadius: number;
}

const SEAM_WIDTH = 0.006;
const SEAM_DEPTH = 0.005;

export type ProfileSample = readonly [axial: number, radius: number];

export function bodyFront(spec: PodSpec, shape: PodShape): number {
  return spec.arm - shape.ringBack;
}

export function podRadius(axial: number, spec: PodSpec, shape: PodShape): number {
  const front = bodyFront(spec, shape);
  if (axial >= front) return shape.lipRadius;
  if (axial >= shape.widestAt) {
    const share = (axial - shape.widestAt) / (front - shape.widestAt);
    return lerp(shape.radius, shape.lipRadius, share * share);
  }
  const share = clamp((shape.widestAt - axial) / (shape.widestAt + shape.tail), 0, 1);
  return shape.radius * Math.pow(1 - Math.pow(share, shape.tailPower), shape.tailRound);
}

export function podProfile(spec: PodSpec, shape: PodShape, steps: number): ProfileSample[] {
  const front = bodyFront(spec, shape);
  const samples: ProfileSample[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const share = i / steps;
    const axial = lerp(-shape.tail, front, 1 - Math.pow(1 - share, 1.6));
    if (Math.abs(axial - shape.seam) > SEAM_WIDTH * 2) {
      samples.push([axial, podRadius(axial, spec, shape)]);
    }
  }
  const seam = podRadius(shape.seam, spec, shape);
  samples.push(
    [shape.seam - SEAM_WIDTH, seam],
    [shape.seam, seam - SEAM_DEPTH],
    [shape.seam + SEAM_WIDTH, seam],
  );
  return samples.sort((a, b) => a[0] - b[0]);
}

export function nacelleTail(): number {
  return INBOARD_NACELLE.back - (INBOARD_NACELLE.front - NACELLE_FRONT_FROM_JOINT_M);
}

export function nacelleRadius(axial: number): number {
  const front = NACELLE_FRONT_FROM_JOINT_M;
  const nose = INBOARD_NACELLE.noseRadius;
  if (axial >= NACELLE.peakAt) {
    return lerp(NACELLE.peak, nose, smoothstep(axial, NACELLE.peakAt, front));
  }
  if (axial >= NACELLE.waistAt) {
    return lerp(NACELLE.waist, NACELLE.peak, smoothstep(axial, NACELLE.waistAt, NACELLE.peakAt));
  }
  const tail = nacelleTail();
  const share = clamp((NACELLE.waistAt - axial) / (NACELLE.waistAt - tail), 0, 1);
  return NACELLE.waist * Math.pow(1 - share * share, NACELLE.tailRound);
}

export function mouthDepth(aroundFromTop: number): number {
  const share = (1 - Math.cos(aroundFromTop)) / 2;
  return NACELLE.mouthDepth * Math.pow(share, NACELLE.mouthPower);
}

export function cowlBack(aroundFromTop: number): number {
  const top = Math.pow((1 + Math.cos(aroundFromTop)) / 2, NACELLE.topPower);
  return -MOTOR_UNIT.behindHub - mouthDepth(aroundFromTop) + NACELLE.topGap * top;
}

export function mouthFront(aroundFromTop: number): number {
  return NACELLE_FRONT_FROM_JOINT_M - mouthDepth(aroundFromTop);
}

export function aroundOf(y: number, z: number): number {
  return Math.atan2(Math.abs(z), y);
}

export function insideNacelleVolume(a: number, y: number, z: number, margin: number): boolean {
  if (a > mouthFront(aroundOf(y, z)) - margin || a < nacelleTail()) return false;
  return Math.hypot(y, z) < nacelleRadius(a) - margin;
}
