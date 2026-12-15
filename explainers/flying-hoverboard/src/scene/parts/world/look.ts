import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import { SUN_POSITIONS, THEME, sunDirection } from '../../../theme';

export interface MistLook {
  color: string;
  strength: number;
  low: number;
  high: number;
  near: number;
  far: number;
}

export interface SkyLook {
  glow: string;
  glowStrength: number;
  glowSpread: number;
  curve: number;
  clouds: number;
  cloudTint: string;
}

export interface WetLook {
  roughness: number;
  dry: number;
  tone: string;
  spread: number;
}

export interface WorldLook {
  mist: MistLook;
  sky: SkyLook;
  lamps: number;
  windows: string;
  windowGlow: number;
  wallLight: number;
  foam: string;
  rimGlow: number;
  albedo: number;
  wet: WetLook;
}

const LOOKS: Readonly<Record<Scheme, WorldLook>> = {
  dark: {
    mist: { color: '#4a6383', strength: 0.42, low: 8, high: 70, near: 90, far: 900 },
    sky: {
      glow: '#d9ab92',
      glowStrength: 0.8,
      glowSpread: 2,
      curve: 0.55,
      clouds: 0.18,
      cloudTint: '#6c7fa6',
    },
    lamps: 2.4,
    windows: '#ffc57a',
    windowGlow: 1.6,
    wallLight: 0.55,
    foam: '#9fb3c4',
    rimGlow: 1.35,
    albedo: 0.62,
    wet: { roughness: 0.22, dry: 2.8, tone: '#8f8d89', spread: 0.03 },
  },
  light: {
    mist: { color: '#e3e8ec', strength: 0.62, low: 10, high: 85, near: 70, far: 750 },
    sky: {
      glow: '#f6f7f6',
      glowStrength: 0.35,
      glowSpread: 1.5,
      curve: 0.7,
      clouds: 0.3,
      cloudTint: '#a9b5c1',
    },
    lamps: 0.25,
    windows: '#3c4650',
    windowGlow: 0.08,
    wallLight: 0.9,
    foam: '#eef2f2',
    rimGlow: 0.75,
    albedo: 0.86,
    wet: { roughness: 0.4, dry: 2, tone: '#c4c2bd', spread: 0.06 },
  },
};

export const LOOK = LOOKS[activeScheme()];

export const SUN_DIRECTION = sunDirection(SUN_POSITIONS[activeScheme()]);

export const PALETTE = {
  rock: THEME.rock,
  limestone: '#b4b2aa',
  stain: '#5d5a55',
  ochre: '#9a8366',
  wetRock: '#4c4f52',
  talus: '#8d8a82',
  bed: '#3b3c36',
  wetGravel: '#6a665c',
  gravel: '#a49d8c',
  grass: '#66743f',
  meadow: '#7d8450',
  forest: THEME.forest,
  darkForest: '#26382d',
  trunk: '#5b4a3c',
  water: THEME.water,
  haze: THEME.haze,
  zenith: THEME.skyZenith,
  horizon: THEME.skyHorizon,
  rim: THEME.rim,
} as const;
