import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId } from './ids';

export interface AuroraColors {
  readonly phase: Readonly<Record<PhaseId, string>>;
  readonly green: string;
  readonly red: string;
  readonly violet: string;
  readonly snap: string;
  readonly pin: string;
  readonly trace: string;
}

export const SKY = {
  zenith: '#050914',
  horizon: '#101a2b',
  room: '#04070e',
  star: '#dfe8ff',
  fieldLine: '#cfe3ff',
} as const;

export const SNOW = {
  lit: '#c9d6e6',
  shade: '#2a3850',
  ice: '#0a1a26',
  spruce: '#0b1512',
  boulder: '#3a3f47',
  log: '#4a3526',
  window: '#ffb45c',
} as const;

export const NIGHT_EARTH = {
  sea: '#071222',
  land: '#101a22',
  coast: '#4f6f8f',
  cityLight: '#ffc978',
  airDay: '#6fb2ff',
  airglow: '#8fcf9a',
  pin: '#ffd98a',
  scale: '#c5d2e6',
} as const;

export const FIELD = {
  room: '#03060f',
  closed: '#74b8ff',
  open: '#b89bff',
  windLine: '#ffe08a',
  windParticle: '#ffd9a0',
  shock: '#ff9d6b',
  edge: '#7fd4e8',
  snap: '#fff1c9',
  jet: '#ffab5c',
  probe: '#ffffff',
  day: '#6fa8dc',
  night: '#16202e',
} as const;

const DARK: AuroraColors = {
  phase: {
    quiet: '#8fb7e8',
    snap: '#ffb454',
    firstLight: '#d6e87a',
    breakup: '#5cf0a0',
    fading: '#c3a9f5',
  },
  green: '#5cf0a0',
  red: '#ff9a8f',
  violet: '#c3a9f5',
  snap: '#ffb454',
  pin: '#7fd4e8',
  trace: '#8ff0b8',
};

const LIGHT: AuroraColors = {
  phase: {
    quiet: '#2f5f96',
    snap: '#8a5200',
    firstLight: '#5a6600',
    breakup: '#00704a',
    fading: '#6547a8',
  },
  green: '#00704a',
  red: '#a8322a',
  violet: '#6547a8',
  snap: '#8a5200',
  pin: '#0b6a80',
  trace: '#0a6b48',
};

export const SCHEME_COLORS: Readonly<Record<Scheme, AuroraColors>> = { dark: DARK, light: LIGHT };

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };
