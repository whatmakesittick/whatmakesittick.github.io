import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import { toRadians } from '@core/math';
import type { PhaseId, Point } from './ids';

export interface HoverboardColors {
  spinUp: string;
  liftOff: string;
  hover: string;
  lean: string;
  cruise: string;
  brake: string;
  landing: string;
  rim: string;
  thrust: string;
  air: string;
  weight: string;
  drag: string;
  centreOfMass: string;
  stopped: string;
  skyZenith: string;
  skyHorizon: string;
  haze: string;
  rock: string;
  forest: string;
  water: string;
  deck: string;
  carbon: string;
  sun: string;
}

export interface SunPosition {
  azimuthDeg: number;
  elevationDeg: number;
}

export const SCHEME_COLORS: Readonly<Record<Scheme, HoverboardColors>> = {
  dark: {
    spinUp: '#8fa3b8',
    liftOff: '#5cc8d6',
    hover: '#7fbf7a',
    lean: '#d9c25a',
    cruise: '#6fa8dc',
    brake: '#f08a3c',
    landing: '#b49ad6',
    rim: '#3ff0ff',
    thrust: '#ffb25c',
    air: '#8cc8f0',
    weight: '#cfc8bb',
    drag: '#f07a8a',
    centreOfMass: '#f2d27a',
    stopped: '#ff6b5c',
    skyZenith: '#142a4f',
    skyHorizon: '#4f6f9a',
    haze: '#3c5676',
    rock: '#6d7480',
    forest: '#2f4a3c',
    water: '#1f3f4f',
    deck: '#e9edf0',
    carbon: '#1c1e22',
    sun: '#9fb8e0',
  },
  light: {
    spinUp: '#5d6b78',
    liftOff: '#16879a',
    hover: '#3f8a3a',
    lean: '#9a8414',
    cruise: '#2f74b5',
    brake: '#c75a12',
    landing: '#6a5cb5',
    rim: '#00b8cc',
    thrust: '#d9731a',
    air: '#2f86c0',
    weight: '#5f5a52',
    drag: '#c23a52',
    centreOfMass: '#a3780f',
    stopped: '#d63a2c',
    skyZenith: '#b8c8d6',
    skyHorizon: '#e4e9ee',
    haze: '#d6dde3',
    rock: '#9a9e9f',
    forest: '#4f6b52',
    water: '#5f7f80',
    deck: '#f4f6f7',
    carbon: '#24262a',
    sun: '#fff4e0',
  },
};

export const SUN_POSITIONS: Readonly<Record<Scheme, SunPosition>> = {
  dark: { azimuthDeg: 235, elevationDeg: 4 },
  light: { azimuthDeg: 150, elevationDeg: 52 },
};

export function sunDirection({ azimuthDeg, elevationDeg }: SunPosition): Point {
  const azimuth = toRadians(azimuthDeg);
  const elevation = toRadians(elevationDeg);
  const level = Math.cos(elevation);
  return [level * Math.cos(azimuth), Math.sin(elevation), level * Math.sin(azimuth)];
}

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };

export const SUN = SUN_POSITIONS[activeScheme()];

export const PHASE_TONES: Readonly<Record<PhaseId, string>> = {
  spinUp: THEME.spinUp,
  liftOff: THEME.liftOff,
  hover: THEME.hover,
  lean: THEME.lean,
  cruise: THEME.cruise,
  brake: THEME.brake,
  landing: THEME.landing,
};
