import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId } from './ids';

export interface ElNinoColors {
  phase: Readonly<Record<PhaseId, string>>;
  surface: string;
  layer: string;
}

export type TemperatureStop = readonly [celsius: number, color: string];

export const TEMPERATURE_STOPS: readonly TemperatureStop[] = [
  [4, '#07142e'],
  [10, '#0d3a6b'],
  [15, '#146a93'],
  [20, '#2fa79e'],
  [23, '#9ccf9a'],
  [25.5, '#f6cf74'],
  [27.5, '#f59a4a'],
  [30, '#e8503c'],
];

export const SEA = {
  room: '#0d1826',
  roomGlow: '#2b4a63',
  plainWarm: '#4fb6c9',
  plainCold: '#123a63',
  foam: '#eaf6f7',
} as const;

export const LAND = {
  forest: '#4f7d46',
  coastDesert: '#c9a878',
  ridge: '#8d7d74',
  snow: '#f3f2ee',
  rock: '#5b4a42',
} as const;

export const AIR = {
  trade: '#dff1ff',
  westerly: '#ffb86b',
  cloudLit: '#fff3e2',
  cloudShade: '#6d7c93',
  rain: '#a9c8dd',
  lightning: '#e9e4ff',
} as const;

export const MARKERS = {
  thermocline: '#f4fbff',
  float: '#ff7a4d',
  buoy: '#ffc83d',
  argo: '#ffd94a',
  thermometer: '#ffffff',
  fish: '#d5e4ea',
  upwelling: '#7fe0d6',
} as const;

export const SCHEME_COLORS: Readonly<Record<Scheme, ElNinoColors>> = {
  dark: {
    phase: {
      tilted: '#6fa8c9',
      bursts: '#e0b35a',
      growing: '#ea8a4c',
      peak: '#ef6350',
      draining: '#b58fc4',
      snapBack: '#58b8b0',
    },
    surface: '#ff8a66',
    layer: '#5cc4d6',
  },
  light: {
    phase: {
      tilted: '#2f6f96',
      bursts: '#8f6509',
      growing: '#b0531a',
      peak: '#b8321f',
      draining: '#7a4f8e',
      snapBack: '#1c756f',
    },
    surface: '#c2411f',
    layer: '#17708a',
  },
};

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };

export function phaseTone(id: PhaseId, colors: ElNinoColors = THEME): string {
  return colors.phase[id];
}
