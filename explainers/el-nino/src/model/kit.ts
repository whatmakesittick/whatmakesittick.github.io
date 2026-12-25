import { lerp, smoothstep, wrapInto } from '@core/math';
import type { KitReading } from '../ids';

export const ARGO_REST_M = 1000;
export const ARGO_DEEPEST_M = 2000;

const ARGO_CYCLE_MONTHS = 2;
const ARGO_SHARES = {
  sinks: [0.12, 0.26],
  dives: [0.56, 0.68],
  rises: [0.72, 0.94],
} as const;

const SATELLITE_PASS_MONTHS = 3;
const SATELLITE_LEAD_MONTHS = 1;
const SATELLITE_FROM_X = -15.5;
const SATELLITE_TO_X = 16;

export function argoDepth(month: number): number {
  const share = wrapInto(month, ARGO_CYCLE_MONTHS) / ARGO_CYCLE_MONTHS;
  const { sinks, dives, rises } = ARGO_SHARES;
  const down =
    ARGO_REST_M * smoothstep(share, ...sinks) +
    (ARGO_DEEPEST_M - ARGO_REST_M) * smoothstep(share, ...dives);
  return down * (1 - smoothstep(share, ...rises));
}

export function satelliteX(month: number): number {
  const share =
    wrapInto(month + SATELLITE_LEAD_MONTHS, SATELLITE_PASS_MONTHS) / SATELLITE_PASS_MONTHS;
  return lerp(SATELLITE_FROM_X, SATELLITE_TO_X, share);
}

export function readKit(
  month: number,
  target: KitReading = { argoDepthM: 0, satelliteX: 0 },
): KitReading {
  target.argoDepthM = argoDepth(month);
  target.satelliteX = satelliteX(month);
  return target;
}
