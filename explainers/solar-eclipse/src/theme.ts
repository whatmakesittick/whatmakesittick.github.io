import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId } from './ids';

export interface EclipseColors {
  readonly phase: Readonly<Record<PhaseId, string>>;
  readonly sun: string;
  readonly corona: string;
  readonly pin: string;
  readonly probe: string;
}

export const SPACE = {
  room: '#02040b',
  trackNow: '#ffcf6b',
  trackLast: '#9db4e8',
  orbit: '#7f8db0',
  sunLine: '#ffd98a',
  ghost: '#8c95ab',
  cityLight: '#ffc978',
  airDay: '#6fb2ff',
  airDusk: '#ff8f4f',
} as const;

export const LAND = {
  cloud: '#f6f4ef',
} as const;

export const SKY = {
  noon: '#3f7fc4',
  steel: '#54708f',
  twilight: '#0d1430',
  sea: '#1d4f68',
  limestone: '#b9ad97',
  dryGrass: '#a08e5f',
  pine: '#46553c',
} as const;

export const SUN = {
  corona: '#eef2ff',
  bead: '#fffaf0',
  moon: '#05060a',
} as const;

export const MOON = {
  earthshine: '#5a7396',
} as const;

const DARK: EclipseColors = {
  phase: {
    outer: '#9db4e8',
    atlantic: '#7fd0e6',
    africa: '#ffcf6b',
    arabia: '#ffab6b',
    spot: '#ffc64d',
    leave: '#b3aeee',
    miss: '#b9bfcc',
    bite: '#ffd98a',
    thin: '#ff9f66',
    dark: '#b7a6ff',
    ring: '#ffd257',
    back: '#ffe2a0',
  },
  sun: '#ffcf6b',
  corona: '#dfe6ff',
  pin: '#7fe0c8',
  probe: '#ff9c7d',
};

const LIGHT: EclipseColors = {
  phase: {
    outer: '#33508f',
    atlantic: '#156a80',
    africa: '#855600',
    arabia: '#97450d',
    spot: '#7a5200',
    leave: '#5048a0',
    miss: '#565d6c',
    bite: '#7c5a08',
    thin: '#9a4513',
    dark: '#5b3fb0',
    ring: '#805800',
    back: '#735710',
  },
  sun: '#855600',
  corona: '#4a5790',
  pin: '#0f6a57',
  probe: '#a63d1c',
};

export const SCHEME_COLORS: Readonly<Record<Scheme, EclipseColors>> = { dark: DARK, light: LIGHT };

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };
