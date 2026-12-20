import { clamp, lerp, smoothstep } from '@core/math';
import { FOOT } from '../../../model/skeleton';

export const RENDER_ORDER = { map: 20, marker: 21, arrow: 22 } as const;

export interface ArrowStyle {
  readonly shaft: number;
  readonly head: number;
  readonly headLength: number;
}

export const ARROW_PER_M: ArrowStyle = { shaft: 0.0021, head: 0.0068, headLength: 0.022 };

export const FORCE_SCALE = {
  perBodyWeight: 0.25,
  kneePerN: 1e-4,
  handPerN: 0.004,
  shown: 0.002,
} as const;

export const MARKER = {
  disc: 0.0105,
  discMax: 0.028,
  dot: 0.0062,
  dotMax: 0.02,
  plumb: 0.0009,
  tick: 0.0085,
  tickMax: 0.022,
  glow: 0.03,
  glowMax: 0.045,
  lift: 0.002,
} as const;

export const SOLE = {
  halfWidth: FOOT.width / 2,
  heelZ: FOOT.heelZ,
  toeZ: FOOT.toeTipZ,
  hingeZ: FOOT.toeHingeZ,
  corner: 0.032,
  halo: 0.045,
  lift: 0.0015,
} as const;

const VIEW = { near: 0.4, far: 6, quietFrom: 1.8, quietBy: 4.6, quietShare: 0.55 } as const;
const SETTLED = 0.01;

export interface ViewScale {
  readonly size: number;
  readonly quiet: number;
}

export function viewScale(cameraDistance: number): ViewScale {
  return {
    size: clamp(cameraDistance, VIEW.near, VIEW.far),
    quiet: lerp(1, VIEW.quietShare, smoothstep(cameraDistance, VIEW.quietFrom, VIEW.quietBy)),
  };
}

export function sameScale(a: ViewScale, b: ViewScale): boolean {
  return Math.abs(a.size / b.size - 1) < SETTLED && Math.abs(a.quiet - b.quiet) < SETTLED;
}
