import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId } from './ids';

export interface ArtemisColors {
  readonly phase: Readonly<Record<PhaseId, string>>;
  readonly path: string;
  readonly kept: string;
  readonly hydrogen: string;
  readonly oxygen: string;
  readonly solid: string;
  readonly mass: string;
  readonly ghost: string;
}

export const SPACE = {
  room: '#04070f',
  star: '#dfe8ff',
} as const;

export const AIR = {
  noonTop: '#2f74b8',
  noonLow: '#bcdcf0',
  eveningTop: '#33507f',
  eveningMiddle: '#b98a86',
  eveningLow: '#ffc27d',
  high: '#101a3c',
  rimDay: '#8cc4ff',
  rimDusk: '#ff8f4f',
  rimNight: '#1d3a66',
  cloud: '#f4f1ea',
  cloudShade: '#8f94ab',
} as const;

export const GROUND = {
  flats: '#6f7a4c',
  sand: '#c9b68c',
  concrete: '#9a958a',
  water: '#2f7f8f',
  sea: '#1b5a78',
  pacific: '#123f5e',
  spray: '#e9f4f7',
  steel: '#6d7278',
  steelDark: '#3f444b',
} as const;

export const SUNLIGHT = {
  high: '#fff6e6',
  evening: '#ffc584',
  low: '#ff8f57',
  space: '#ffffff',
  fill: '#8ea6cc',
} as const;

export const ROCKET = {
  foam: '#c4662c',
  foamLight: '#dd8a45',
  white: '#f0eee8',
  check: '#1c1d20',
  worm: '#d8322a',
  metal: '#a9adb3',
  nozzle: '#4c4a4a',
  propellant: '#8a7a6d',
  cutEdge: '#f3d9b8',
  wing: '#24365f',
  wingEdge: '#c79a58',
  shield: '#5a4434',
  charred: '#2b2320',
  chute: '#ef6a2c',
  chuteWhite: '#f7f3ea',
} as const;

export const FIRE = {
  core: '#fff3d0',
  middle: '#ffb347',
  edge: '#ff6a1f',
  smokeLit: '#f2a765',
  smokeShade: '#6d6678',
  steam: '#f6f4f0',
  hydrogen: '#9fc8ff',
  diamond: '#ffd9c0',
  entryHot: '#fff1dc',
  entryMiddle: '#ff8a3c',
  entryEdge: '#d9478f',
} as const;

export const MOON = {
  light: '#ded8cc',
  shade: '#2a2b30',
  earthshine: '#5a7396',
} as const;

const DARK: ArtemisColors = {
  phase: {
    fuel: '#9fd8ff',
    boost: '#ffb84d',
    climb: '#ff8f5a',
    orbit: '#8fb4ff',
    moon: '#d9d5cc',
    home: '#ff7d6b',
    fall: '#c7a0ff',
    arrival: '#e0a0e8',
  },
  path: '#ffd36b',
  kept: '#c7a0ff',
  hydrogen: '#8fdcff',
  oxygen: '#78a4ff',
  solid: '#d6a06f',
  mass: '#ffb84d',
  ghost: '#9fb4d8',
};

const LIGHT: ArtemisColors = {
  phase: {
    fuel: '#1f5f87',
    boost: '#8a5200',
    climb: '#a03f12',
    orbit: '#2c55a8',
    moon: '#5f5a50',
    home: '#a8321f',
    fall: '#6b3fa8',
    arrival: '#8a3a94',
  },
  path: '#7a5a00',
  kept: '#6b3fa8',
  hydrogen: '#1a6585',
  oxygen: '#2f52b8',
  solid: '#7f4d1f',
  mass: '#8a5200',
  ghost: '#4a5a7a',
};

export const SCHEME_COLORS: Readonly<Record<Scheme, ArtemisColors>> = { dark: DARK, light: LIGHT };

export const ROUTE = {
  real: DARK.path,
  miss: DARK.kept,
  steep: '#ff7a4d',
  ghost: DARK.ghost,
} as const;

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };
