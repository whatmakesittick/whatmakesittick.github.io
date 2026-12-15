import { toRadians } from '@core/math';
import { CAMERA_FOV } from '@core/scene/constants';
import type { Scheme } from '@core/theme';
import type { SurfaceKind } from '../../../ids';
import { SCHEME_COLORS } from '../../../theme';

export const POINT_SIZE_PER_METRE = 1 / Math.tan(toRadians(CAMERA_FOV) / 2);

export const RENDER_ORDER = {
  shadow: -2,
  glow: -1,
  particles: 1,
  airflow: 2,
  rings: 11,
  overlay: 12,
} as const;

export const PARTICLE_KINDS = ['mist', 'dust', 'spray', 'foam', 'grit', 'leaf'] as const;

export type ParticleKind = (typeof PARTICLE_KINDS)[number];

export type Span = readonly [number, number];

export interface KindSpec {
  count: number;
  rate: number;
  life: Span;
  outward: Span;
  rise: Span;
  lift: Span;
  gravity: number;
  curl: number;
  drag: number;
  wind: number;
  bounce: number;
  size: Span;
  opacity: number;
  dim: number;
  sheets: number;
  streak: number;
}

export const KIND_SPECS: Readonly<Record<ParticleKind, KindSpec>> = {
  mist: {
    count: 200,
    rate: 70,
    life: [1.8, 2.8],
    outward: [2.4, 4.2],
    rise: [0.05, 0.3],
    lift: [0.05, 0.3],
    gravity: -0.05,
    curl: 0,
    drag: 0.45,
    wind: 0.3,
    bounce: 0,
    size: [0.5, 1.6],
    opacity: 0.2,
    dim: 1,
    sheets: 15,
    streak: 0.9,
  },
  dust: {
    count: 520,
    rate: 340,
    life: [0.8, 1.5],
    outward: [6, 10.5],
    rise: [0, 0.08],
    lift: [0.02, 0.07],
    gravity: 0,
    curl: 4.5,
    drag: 1.5,
    wind: 0,
    bounce: 0,
    size: [0.05, 0.16],
    opacity: 0.4,
    dim: 1,
    sheets: 0,
    streak: 0.09,
  },
  spray: {
    count: 1250,
    rate: 950,
    life: [0.7, 1.3],
    outward: [2.6, 7.5],
    rise: [1.4, 4.8],
    lift: [0, 0.08],
    gravity: 9.8,
    curl: 0,
    drag: 0.5,
    wind: 0,
    bounce: -1,
    size: [0.05, 0.08],
    opacity: 0.75,
    dim: 0.3,
    sheets: 15,
    streak: 0.06,
  },
  foam: {
    count: 420,
    rate: 1100,
    life: [0.2, 0.38],
    outward: [0.6, 1.8],
    rise: [0, 0.2],
    lift: [0, 0.04],
    gravity: 0,
    curl: 0,
    drag: 2,
    wind: 0,
    bounce: 0,
    size: [0.1, 0.16],
    opacity: 0.9,
    dim: 0.5,
    sheets: 22,
    streak: 0.18,
  },
  grit: {
    count: 260,
    rate: 280,
    life: [0.4, 0.8],
    outward: [8, 13],
    rise: [0.1, 1.2],
    lift: [0.01, 0.05],
    gravity: 9.8,
    curl: 0,
    drag: 0.7,
    wind: 0,
    bounce: 0.25,
    size: [0.03, 0.045],
    opacity: 1,
    dim: 0,
    sheets: 0,
    streak: 0.025,
  },
  leaf: {
    count: 18,
    rate: 4,
    life: [3, 4.5],
    outward: [1.6, 3.4],
    rise: [2.6, 4.6],
    lift: [0.05, 0.2],
    gravity: 3.2,
    curl: 0,
    drag: 1.2,
    wind: 0,
    bounce: 0,
    size: [0.1, 0.1],
    opacity: 0.95,
    dim: 0,
    sheets: 0,
    streak: 0,
  },
};

export const SURFACE_RATES: Readonly<Record<SurfaceKind, Partial<Record<ParticleKind, number>>>> = {
  pad: { dust: 1, grit: 1 },
  water: { spray: 1, foam: 1, mist: 1 },
  platform: { dust: 0.75, grit: 0.55, leaf: 1 },
};

export const DOWNWASH = {
  seed: 1729,
  ring: { x: 1.25, z: 0.95, grow: 0.12, growCap: 3.5 },
  spread: [0.85, 1.08] as Span,
  sizeJitter: [0.75, 1.25] as Span,
  gritFrom: [0.45, 0.85] as Span,
  speedFloor: 0.55,
  floorGrip: 0.7,
  fadeIn: 0.12,
  fadePower: 1.4,
  sheetJitter: 0.035,
  backBias: 0.75,
  sprayLean: 0.28,
  wakeLean: 0.5,
  maxStep: 0.1,
  prewarmSeconds: 2.6,
  prewarmStep: 1 / 30,
  jumpM: 3,
  anchorReach: 1.5,
  flutter: { rate: 5.5, sway: 0.7, amplitude: 0.18 },
  rimReach: [0.6, 3.6] as Span,
  maxPointShare: 0.5,
} as const;

export const SHADOW_LIGHT = { minElevationDeg: 55 } as const;

export const SHADOW = {
  lift: 0.015,
  waterLift: 0.03,
  waterShare: 0.6,
  fade: [1.2, 8] as Span,
  deckY: 0.53,
  deckAlpha: 0.72,
  propAlpha: 0.2,
  blurRev: 4,
  margin: 0.2,
} as const;

export const RIM_GLOW = {
  deckY: 0.54,
  fade: [0.5, 2] as Span,
  soft: [0.07, 0.3] as Span,
  band: 0.9,
  fill: 0.32,
  reach: 2.6,
  lift: 0.02,
} as const;

export interface EffectsLook {
  dust: string;
  grit: string;
  spray: string;
  mist: string;
  leaf: string;
  foam: string;
  shadow: string;
  shadowOpacity: number;
  shadowSoft: Span;
  rimGlow: number;
  rimTint: number;
  airSlow: string;
  airMid: string;
  airFast: string;
  quarter: string;
  ringIdle: string;
}

export const EFFECTS_LOOKS: Readonly<Record<Scheme, EffectsLook>> = {
  dark: {
    dust: '#8f8a80',
    grit: '#2c2b2a',
    spray: '#c4d8e4',
    mist: '#9fb6c6',
    leaf: '#6e5a34',
    foam: '#eef7fb',
    shadow: '#05080f',
    shadowOpacity: 0.55,
    shadowSoft: [0.035, 0.13],
    rimGlow: 0.95,
    rimTint: 0.8,
    airSlow: SCHEME_COLORS.dark.air,
    airMid: '#e8e4d8',
    airFast: SCHEME_COLORS.dark.thrust,
    quarter: '#f6f1e4',
    ringIdle: '#5d6670',
  },
  light: {
    dust: '#a3967e',
    grit: '#4a453e',
    spray: '#fbfdff',
    mist: '#f1f5f8',
    leaf: '#6b5a2c',
    foam: '#ffffff',
    shadow: '#1d2430',
    shadowOpacity: 0.42,
    shadowSoft: [0.03, 0.1],
    rimGlow: 0.5,
    rimTint: 0.28,
    airSlow: SCHEME_COLORS.light.air,
    airMid: '#b9b4a6',
    airFast: SCHEME_COLORS.light.thrust,
    quarter: '#ffffff',
    ringIdle: '#8b9096',
  },
};

export const FLOW = {
  linesPerProp: 8,
  samples: { inflow: 10, wake: 16, turn: 6, wall: 8 },
  discShare: 0.8,
  inflowHeight: 0.62,
  inflowMaxShare: 1.45,
  inflowLeanMax: 0.8,
  turnRadius: 0.32,
  turnMin: 0.06,
  skim: 0.06,
  wallRun: 1.7,
  wallRise: 0.22,
  wallShare: 0.55,
  wallDecay: 0.6,
  speedFloorShare: 0.3,
  fadeIn: 0.18,
  fadeOut: 0.3,
  dashTau: 0.012,
  slowMotion: 0.055,
  width: 0.0009,
  base: 0.1,
  above: 0.3,
  opacity: 0.8,
} as const;

export interface ArrowStyle {
  shaft: number;
  head: number;
  headLength: number;
}

export const ARROW_STYLES = {
  main: { shaft: 0.015, head: 0.048, headLength: 0.13 },
  side: { shaft: 0.01, head: 0.036, headLength: 0.1 },
  motor: { shaft: 0.0065, head: 0.024, headLength: 0.06 },
} as const satisfies Record<string, ArrowStyle>;

export const FORCES = {
  motorMeanM: 0.42,
  motorGain: 2,
  motorBaseY: 0.6,
  dash: 0.07,
  gap: 0.045,
  maxDashes: 40,
  ringTube: 0.02,
  ringLoad: { base: 0.55, gain: 1.6, min: 0.15 },
  shown: 0.001,
} as const;

export const COM = {
  system: 0.07,
  part: 0.042,
  plumb: 0.005,
} as const;

export const OVERLAY_FINISH = {
  roughness: 0.45,
  metalness: 0.05,
  emissiveIntensity: 0.45,
} as const;

export const FADE_SECONDS = 0.35;
