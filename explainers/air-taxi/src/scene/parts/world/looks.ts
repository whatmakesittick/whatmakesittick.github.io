import type { Scheme } from '@core/theme';

export interface WorldLook {
  readonly zenith: string;
  readonly horizon: string;
  readonly horizonSun: string;
  readonly glow: string;
  readonly belt: string;
  readonly cloud: string;
  readonly cloudLit: string;
  readonly cover: number;
  readonly sunLight: string;
  readonly sunPower: number;
  readonly skyLight: string;
  readonly groundLight: string;
  readonly haze: number;
  readonly hazeHeight: number;
  readonly night: number;
  readonly sand: string;
  readonly urban: string;
  readonly green: string;
  readonly asphalt: string;
  readonly sea: string;
  readonly shallow: string;
  readonly shadow: number;
}

export const WORLD_LOOKS: Readonly<Record<Scheme, WorldLook>> = {
  dark: {
    zenith: '#0b1630',
    horizon: '#6b6a8c',
    horizonSun: '#ff9550',
    glow: '#ffb46a',
    belt: '#b98a9c',
    cloud: '#4a4f72',
    cloudLit: '#ff9e6e',
    cover: 0.55,
    sunLight: '#ff9a55',
    sunPower: 2.6,
    skyLight: '#3b4f86',
    groundLight: '#3a2d2a',
    haze: 1 / 2600,
    hazeHeight: 320,
    night: 1,
    sand: '#a08670',
    urban: '#8d8782',
    green: '#3e5a3c',
    asphalt: '#2c2d31',
    sea: '#0c2a40',
    shallow: '#1f5e6e',
    shadow: 0,
  },
  light: {
    zenith: '#2a66c2',
    horizon: '#c9dbe8',
    horizonSun: '#eef1ee',
    glow: '#fff1d2',
    belt: '#c9dbe8',
    cloud: '#e9eef4',
    cloudLit: '#ffffff',
    cover: 0.3,
    sunLight: '#fff0d8',
    sunPower: 2.9,
    skyLight: '#8fb3e2',
    groundLight: '#c9b48e',
    haze: 1 / 5200,
    hazeHeight: 420,
    night: 0,
    sand: '#ead8b2',
    urban: '#d8d1c4',
    green: '#6f9150',
    asphalt: '#6a6c70',
    sea: '#127f9c',
    shallow: '#47cfc4',
    shadow: 0.55,
  },
};
