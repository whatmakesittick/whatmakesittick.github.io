import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId } from './ids';

export interface SpaceStationColors {
  phase: Readonly<Record<PhaseId, string>>;
  warm: string;
  cold: string;
  water: string;
}

export const SCHEME_COLORS: Readonly<Record<Scheme, SpaceStationColors>> = {
  dark: {
    phase: {
      steady: '#8fa6b8',
      trip: '#ef6a4a',
      shift: '#e0b04c',
      remove: '#b9a6d9',
      install: '#7fb2ef',
      restart: '#7fcf9a',
    },
    warm: '#ff8a4c',
    cold: '#5cc8ff',
    water: '#4fd0c0',
  },
  light: {
    phase: {
      steady: '#4f6b80',
      trip: '#c23d1e',
      shift: '#96690c',
      remove: '#6d55a0',
      install: '#2f6bb0',
      restart: '#2c7d4b',
    },
    warm: '#ff8a4c',
    cold: '#5cc8ff',
    water: '#4fd0c0',
  },
};

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };
