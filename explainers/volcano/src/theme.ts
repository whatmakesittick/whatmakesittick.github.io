import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId } from './ids';

export interface VolcanoColors {
  readonly phase: Readonly<Record<PhaseId, string>>;
  readonly measured: string;
  readonly line: string;
  readonly window: string;
  readonly level: string;
  readonly start: string;
}

export const ROOM = {
  dark: '#0b0a10',
  glow: '#241a1f',
} as const;

export const SKY = {
  dayTop: '#2f6fb0',
  dayLow: '#bfd6e4',
  duskTop: '#26315c',
  duskMiddle: '#8a5a72',
  duskLow: '#ff9d5c',
  nightTop: '#05070f',
  nightLow: '#0f1424',
  star: '#dfe6ff',
} as const;

export const SUNLIGHT = {
  high: '#fff4e2',
  low: '#ffb070',
  fill: '#8ea4c8',
} as const;

export const ROCK = {
  face: '#4a4541',
  faceDeep: '#2b2726',
  layer: '#6a625b',
  warm: '#7a2f1c',
  hot: '#d2571f',
  edge: '#e9dcc8',
  plain: '#3d3a37',
  tephra: '#5b5148',
  crust: '#1c1a1b',
  crustOld: '#4b4847',
} as const;

export const MAGMA = {
  melt: '#ff7a24',
  core: '#ffd27a',
  bubble: '#ffe9b8',
  crystal: '#9db84f',
  gas: '#2a1210',
} as const;

export const LAVA = {
  hottest: '#ffe08a',
  yellow: '#ffb52e',
  orange: '#ff7a1a',
  red: '#d42f12',
  black: '#171314',
  flame: '#6fa8ff',
} as const;

export const CLOUD = {
  gas: '#ece7e0',
  gasFoot: '#d9cbb9',
  ash: '#75604b',
  dust: '#9c8b74',
  column: '#96918e',
  columnFoot: '#54504f',
} as const;

export const PIECE = {
  spatter: '#ff6a1f',
  cinder: '#3a2f2d',
  pumice: '#b9ac98',
  reticulite: '#c9963c',
  hair: '#e2b04a',
} as const;

export const DRAWING = {
  steel: '#6f665d',
  line: '#ffe2b0',
  arrow: '#ffc46b',
  mark: '#7fe0d0',
} as const;

const DARK: VolcanoColors = {
  phase: {
    refill: '#8fa9d6',
    overflow: '#e3b45c',
    fountain: '#ff8a4c',
    stop: '#c79be0',
  },
  measured: '#efe7d8',
  line: '#7fe0d0',
  window: '#7fc0d8',
  level: '#c9bda8',
  start: '#ff8a4c',
};

const LIGHT: VolcanoColors = {
  phase: {
    refill: '#3f5c93',
    overflow: '#7a5809',
    fountain: '#a43e0c',
    stop: '#6d4487',
  },
  measured: '#1a1b1e',
  line: '#0f6457',
  window: '#1f6078',
  level: '#5a5346',
  start: '#a43e0c',
};

export const SCHEME_COLORS: Readonly<Record<Scheme, VolcanoColors>> = { dark: DARK, light: LIGHT };

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };
