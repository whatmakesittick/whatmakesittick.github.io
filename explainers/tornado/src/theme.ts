import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId } from './ids';

export interface TornadoColors {
  readonly phase: Readonly<Record<PhaseId, string>>;
  readonly windCurve: string;
  readonly widthCurve: string;
  readonly point: string;
  readonly warm: string;
  readonly cool: string;
}

export const ROOM = { dark: '#0d1216', haze: '#a9b3b6' } as const;

export const AIR = {
  warm: '#ff9a4a',
  cool: '#62b0ff',
  ring: '#ffd878',
  arrow: '#f6ead2',
} as const;

export type ScaleStop = readonly [value: number, color: string];

export const RAIN_SCALE: readonly ScaleStop[] = [
  [8, '#2b5f9e'],
  [18, '#4aa3c7'],
  [28, '#3fae4c'],
  [38, '#e7cf3a'],
  [48, '#e5772c'],
  [56, '#c9302b'],
  [64, '#d88bd6'],
];

export const WIND_SCALE: readonly ScaleStop[] = [
  [-50, '#9df2c8'],
  [-25, '#2fae78'],
  [-3, '#2c5a49'],
  [3, '#66393a'],
  [25, '#d0443f'],
  [50, '#ffb0a0'],
];

const DARK: TornadoColors = {
  phase: {
    storm: '#8fb0d6',
    wind: '#7fd0bd',
    funnel: '#e3b45c',
    rope: '#d99be0',
    after: '#b5bcc4',
  },
  windCurve: '#7fd0bd',
  widthCurve: '#e3b45c',
  point: '#efe7d8',
  warm: '#ffab66',
  cool: '#86bfff',
};

const LIGHT: TornadoColors = {
  phase: {
    storm: '#33588a',
    wind: '#126354',
    funnel: '#7a5809',
    rope: '#74418a',
    after: '#50565e',
  },
  windCurve: '#126354',
  widthCurve: '#7a5809',
  point: '#1a1b1e',
  warm: '#96450c',
  cool: '#1f5f9c',
};

export const SCHEME_COLORS: Readonly<Record<Scheme, TornadoColors>> = { dark: DARK, light: LIGHT };

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };
