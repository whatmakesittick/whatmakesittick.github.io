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
    zenith: '#0c2048',
    horizon: '#34476e',
    horizonSun: '#ff9a4e',
    glow: '#ffb466',
    belt: '#7d6a86',
    cloud: '#222c48',
    cloudLit: '#f39a6a',
    cover: 0.5,
    sunLight: '#ffb47c',
    sunPower: 1.35,
    skyLight: '#1e2d52',
    groundLight: '#3a2c2a',
    haze: 1 / 3200,
    hazeHeight: 190,
    night: 1,
    sand: '#7c6858',
    urban: '#77716d',
    green: '#2f4a33',
    asphalt: '#1f2024',
    sea: '#0a2236',
    shallow: '#1a5262',
    shadow: 0,
  },
  light: {
    zenith: '#1b58c0',
    horizon: '#a9c6df',
    horizonSun: '#e8eeee',
    glow: '#fff0d0',
    belt: '#b9d2e6',
    cloud: '#eef2f7',
    cloudLit: '#ffffff',
    cover: 0.28,
    sunLight: '#fff1dc',
    sunPower: 1.6,
    skyLight: '#5f84bd',
    groundLight: '#b8a07a',
    haze: 1 / 9000,
    hazeHeight: 450,
    night: 0,
    sand: '#d9bf93',
    urban: '#cbbfa9',
    green: '#62874a',
    asphalt: '#6f6a64',
    sea: '#0a86a3',
    shallow: '#41d2c4',
    shadow: 0.42,
  },
};
