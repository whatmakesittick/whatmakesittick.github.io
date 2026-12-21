import { FULL_TURN, toRadians } from '@core/math';
import { STEP_SECONDS } from '../phases';
import { GAIT_DATA } from './gaitData';
import type { FourierFit, GaitCurveKey } from './gaitData';

export type { FourierFit, GaitCurveKey } from './gaitData';

export const STRIDE_SECONDS = 2 * STEP_SECONDS;
export const STANCE_SHARE = GAIT_DATA.stanceShare;
export const HALF_STRIDE = 0.5;
export const DOUBLE_SUPPORT_SECONDS = (STANCE_SHARE - HALF_STRIDE) * STRIDE_SECONDS;

export function wrapShare(share: number): number {
  return share - Math.floor(share);
}

export function evaluateFit(fit: FourierFit, share: number): number {
  const turn = FULL_TURN * wrapShare(share);
  return fit.cos.reduce(
    (value, c, k) => value + c * Math.cos((k + 1) * turn) + fit.sin[k] * Math.sin((k + 1) * turn),
    fit.a0,
  );
}

export function curveAt(key: GaitCurveKey, share: number): number {
  return toRadians(evaluateFit(GAIT_DATA.curves[key], share));
}

export function strideShare(seconds: number): number {
  return wrapShare(seconds / STRIDE_SECONDS);
}
