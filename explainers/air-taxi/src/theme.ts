import { toRadians } from '@core/math';
import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId, Point } from './ids';

export interface AirTaxiColors {
  spinUp: string;
  hover: string;
  tilt: string;
  handover: string;
  wing: string;
  cruise: string;
  slowDown: string;
  approach: string;
  landing: string;
  propLift: string;
  wingLift: string;
  weight: string;
  shortfall: string;
  air: string;
  paint: string;
  tailBlue: string;
  glass: string;
  blade: string;
  bladeTip: string;
  spinner: string;
  linkageDrive: string;
  linkageFollower: string;
  cable: string;
  navRed: string;
  navGreen: string;
  skyZenith: string;
  skyHorizon: string;
  haze: string;
  sand: string;
  sea: string;
  deck: string;
  deckMarking: string;
  windowLight: string;
  sun: string;
}

export interface SunPosition {
  azimuthDeg: number;
  elevationDeg: number;
}

export const SCHEME_COLORS: Readonly<Record<Scheme, AirTaxiColors>> = {
  dark: {
    spinUp: '#9aa7b4',
    hover: '#f2a33a',
    tilt: '#e8c25a',
    handover: '#8fcf7f',
    wing: '#5bb8f5',
    cruise: '#8f9fe0',
    slowDown: '#6fc3d6',
    approach: '#e8b45a',
    landing: '#a8b3bf',
    propLift: '#f2a33a',
    wingLift: '#5bb8f5',
    weight: '#e8e4dc',
    shortfall: '#ff6b6b',
    air: '#b9e3ff',
    paint: '#f4f3ef',
    tailBlue: '#1f5fbf',
    glass: '#141a22',
    blade: '#23262b',
    bladeTip: '#c9ccd1',
    spinner: '#15171a',
    linkageDrive: '#121314',
    linkageFollower: '#4a4f57',
    cable: '#ffb347',
    navRed: '#ff3b30',
    navGreen: '#34c759',
    skyZenith: '#1b2a4a',
    skyHorizon: '#f0a36b',
    haze: '#c98f6e',
    sand: '#6e5a48',
    sea: '#1d3b52',
    deck: '#5a5d61',
    deckMarking: '#f2c94c',
    windowLight: '#ffd9a0',
    sun: '#ffb070',
  },
  light: {
    spinUp: '#6b7785',
    hover: '#d9822b',
    tilt: '#c79a1f',
    handover: '#4f9a3f',
    wing: '#2f7fd1',
    cruise: '#5a68b8',
    slowDown: '#2b93a8',
    approach: '#c8862a',
    landing: '#6b7785',
    propLift: '#d9822b',
    wingLift: '#2f7fd1',
    weight: '#3b3f46',
    shortfall: '#d93636',
    air: '#4a9bd6',
    paint: '#f7f6f2',
    tailBlue: '#1f5fbf',
    glass: '#1a222c',
    blade: '#23262b',
    bladeTip: '#c9ccd1',
    spinner: '#15171a',
    linkageDrive: '#121314',
    linkageFollower: '#5a606a',
    cable: '#e07b1a',
    navRed: '#ff3b30',
    navGreen: '#34c759',
    skyZenith: '#4f8fd6',
    skyHorizon: '#d8e8f2',
    haze: '#dfe7ec',
    sand: '#e6d5b5',
    sea: '#2ab3b8',
    deck: '#9a9da1',
    deckMarking: '#e5b62e',
    windowLight: '#fff1d6',
    sun: '#fff4e0',
  },
};

export const SUN_POSITIONS: Readonly<Record<Scheme, SunPosition>> = {
  dark: { azimuthDeg: 35, elevationDeg: 2 },
  light: { azimuthDeg: 218, elevationDeg: 24 },
};

export function sunDirection({ azimuthDeg, elevationDeg }: SunPosition): Point {
  const azimuth = toRadians(azimuthDeg);
  const elevation = toRadians(elevationDeg);
  const level = Math.cos(elevation);
  return [level * Math.cos(azimuth), Math.sin(elevation), level * Math.sin(azimuth)];
}

export function schemeColors(scheme: Scheme): AirTaxiColors {
  return SCHEME_COLORS[scheme];
}

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };

export const SUN = SUN_POSITIONS[activeScheme()];

export function phaseTone(id: PhaseId, colors: AirTaxiColors = THEME): string {
  return colors[id];
}
