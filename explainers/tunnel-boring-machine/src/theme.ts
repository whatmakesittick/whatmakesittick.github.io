import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId, SoilId } from './ids';

export interface TunnelColors {
  push: string;
  build: string;
  climb: string;
  lastMetres: string;
  breakthrough: string;
  intoShaft: string;
  headPaint: string;
  mud: string;
  shieldSteel: string;
  bareSteel: string;
  jackRod: string;
  concrete: string;
  gasket: string;
  slurry: string;
  grout: string;
  groutFresh: string;
  grease: string;
  water: string;
  riverSurface: string;
  crust: string;
  silt: string;
  sand: string;
  clay: string;
  strengthened: string;
  cutFace: string;
  shaftConcrete: string;
  portalRed: string;
  turf: string;
  fence: string;
  lampWarm: string;
  daylight: string;
  fill: string;
  sky: string;
  support: string;
  waterForce: string;
  earthForce: string;
  friction: string;
  jackForce: string;
  feedFlow: string;
  alert: string;
}

export const SCHEME_COLORS: Readonly<Record<Scheme, TunnelColors>> = {
  dark: {
    push: '#d9a441',
    build: '#9fb4c7',
    climb: '#6fa8dc',
    lastMetres: '#c8b27a',
    breakthrough: '#e0703c',
    intoShaft: '#8fc78a',
    headPaint: '#b98a2e',
    mud: '#6d6a63',
    shieldSteel: '#3a3d40',
    bareSteel: '#a9adb0',
    jackRod: '#d6dadd',
    concrete: '#b9b6ae',
    gasket: '#2b2b2b',
    slurry: '#6b5a44',
    grout: '#7a92a6',
    groutFresh: '#4a6d8f',
    grease: '#4e2f0f',
    water: '#20384a',
    riverSurface: '#4f6f86',
    crust: '#6e5c45',
    silt: '#5d5a54',
    sand: '#8a7d64',
    clay: '#6f6253',
    strengthened: '#8f8a7e',
    cutFace: '#4a463f',
    shaftConcrete: '#a8a59e',
    portalRed: '#9e3b2c',
    turf: '#3f6b3a',
    fence: '#e07b2a',
    lampWarm: '#ffc98a',
    daylight: '#dfe6ee',
    fill: '#3c4450',
    sky: '#9aa6b2',
    support: '#f0a64a',
    waterForce: '#6fb6e8',
    earthForce: '#a7835a',
    friction: '#9aa0a6',
    jackForce: '#f2f2f2',
    feedFlow: '#7fc4d9',
    alert: '#ef5a48',
  },
  light: {
    push: '#b07d1c',
    build: '#5f7f9c',
    climb: '#2f73b5',
    lastMetres: '#8f7a3e',
    breakthrough: '#c4501c',
    intoShaft: '#4b9445',
    headPaint: '#c79a3a',
    mud: '#8a867d',
    shieldSteel: '#5a5f64',
    bareSteel: '#c3c7ca',
    jackRod: '#e8ebee',
    concrete: '#d9d6cf',
    gasket: '#3a3a3a',
    slurry: '#8a7558',
    grout: '#7f97a9',
    groutFresh: '#3f5f80',
    grease: '#6a4316',
    water: '#7fa6c2',
    riverSurface: '#a9c4d8',
    crust: '#b49d7e',
    silt: '#b3aea4',
    sand: '#d2c4a4',
    clay: '#a99886',
    strengthened: '#cfc9bb',
    cutFace: '#d8d2c6',
    shaftConcrete: '#cfccc5',
    portalRed: '#b2402f',
    turf: '#5f8f55',
    fence: '#e8893a',
    lampWarm: '#ffd9a8',
    daylight: '#f4f7fa',
    fill: '#c9d0d8',
    sky: '#d6e2ec',
    support: '#d4862a',
    waterForce: '#2f86c9',
    earthForce: '#8a6438',
    friction: '#6b7178',
    jackForce: '#3a3f45',
    feedFlow: '#2f9ab8',
    alert: '#d23f2e',
  },
};

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };

export const PHASE_TONES: Readonly<Record<PhaseId, string>> = {
  push: THEME.push,
  build: THEME.build,
  climb: THEME.climb,
  lastMetres: THEME.lastMetres,
  breakthrough: THEME.breakthrough,
  intoShaft: THEME.intoShaft,
};

export const SOIL_COLORS: Readonly<Record<SoilId, string>> = {
  sand: THEME.sand,
  silt: THEME.silt,
  clay: THEME.clay,
};
