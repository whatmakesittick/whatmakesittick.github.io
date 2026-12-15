import { toRadians } from '@core/math';
import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId, Point } from './ids';

export interface CatchColors {
  fall: string;
  brake: string;
  trim: string;
  steer: string;
  close: string;
  hang: string;
  orbit: string;
  bellyFlop: string;
  flip: string;
  approach: string;
  shipClose: string;
  shipHang: string;
  flame: string;
  air: string;
  armForce: string;
  weight: string;
  path: string;
  skyZenith: string;
  skyHorizon: string;
  haze: string;
  ground: string;
  sea: string;
  steel: string;
  tile: string;
  sun: string;
}

export interface SunPosition {
  azimuthDeg: number;
  elevationDeg: number;
}

export const SCHEME_COLORS: Readonly<Record<Scheme, CatchColors>> = {
  dark: {
    fall: '#6fa8dc',
    brake: '#f08a3c',
    trim: '#e8a54b',
    steer: '#d9c25a',
    close: '#9aa7b4',
    hang: '#7fbf7a',
    orbit: '#9a8fd6',
    bellyFlop: '#5f9fd3',
    flip: '#ef7f45',
    approach: '#dcb04f',
    shipClose: '#a3adb8',
    shipHang: '#86c47f',
    flame: '#ffb25c',
    air: '#8cc8f0',
    armForce: '#7fd18a',
    weight: '#cfc8bb',
    path: '#f2d27a',
    skyZenith: '#1d3f73',
    skyHorizon: '#f0b273',
    haze: '#c9a27e',
    ground: '#8a7a5c',
    sea: '#2f5670',
    steel: '#c9ccd1',
    tile: '#17181b',
    sun: '#ffd29a',
  },
  light: {
    fall: '#2f74b5',
    brake: '#c75a12',
    trim: '#b97812',
    steer: '#9a8414',
    close: '#5d6b78',
    hang: '#3f8a3a',
    orbit: '#6a5cb5',
    bellyFlop: '#2c6fa8',
    flip: '#c4541c',
    approach: '#a3780f',
    shipClose: '#626e7a',
    shipHang: '#468f40',
    flame: '#ff9a3c',
    air: '#3f8fc7',
    armForce: '#2f9a46',
    weight: '#5b5f66',
    path: '#b8860b',
    skyZenith: '#3d7cc9',
    skyHorizon: '#cfe0ee',
    haze: '#d8e2ea',
    ground: '#b3a27c',
    sea: '#3c7a9a',
    steel: '#d4d7dc',
    tile: '#141518',
    sun: '#fff4e0',
  },
};

export const SUN_POSITIONS: Readonly<Record<Scheme, SunPosition>> = {
  dark: { azimuthDeg: 125, elevationDeg: 11 },
  light: { azimuthDeg: 110, elevationDeg: 38 },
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
  fall: THEME.fall,
  brake: THEME.brake,
  trim: THEME.trim,
  steer: THEME.steer,
  close: THEME.close,
  hang: THEME.hang,
  orbit: THEME.orbit,
  bellyFlop: THEME.bellyFlop,
  flip: THEME.flip,
  approach: THEME.approach,
  shipClose: THEME.shipClose,
  shipHang: THEME.shipHang,
};
