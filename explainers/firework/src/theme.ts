import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PaletteId, PhaseId } from './ids';

export interface FireworkColors {
  phase: Readonly<Record<PhaseId, string>>;
  width: string;
}

export interface StarColors {
  first: string;
  second: string;
}

export const STAR_COLORS: Readonly<Record<PaletteId, StarColors>> = {
  ball: { first: '#ff4a3d', second: '#4d8dff' },
  core: { first: '#4fe58a', second: '#ffd23d' },
  ring: { first: '#ff9440', second: '#f4efe2' },
  heart: { first: '#ff6f9c', second: '#ff4a3d' },
};

export const NIGHT = {
  room: '#1b1815',
  trail: '#ffb35c',
  flash: '#ffe2b8',
} as const;

export const CLOSE_UP = { ground: '#101318', frame: '#d8dee6' } as const;

export const SCHEME_COLORS: Readonly<Record<Scheme, FireworkColors>> = {
  dark: {
    phase: {
      packed: '#c9a26a',
      launch: '#e08a4a',
      climb: '#8f9aa6',
      burst: '#f2d58a',
      change: '#6fa8ff',
      fade: '#a3968a',
    },
    width: '#f2d58a',
  },
  light: {
    phase: {
      packed: '#8a6428',
      launch: '#b4561c',
      climb: '#5d6a78',
      burst: '#a47a12',
      change: '#2f62c4',
      fade: '#7d6f62',
    },
    width: '#a47a12',
  },
};

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };

export function phaseTone(id: PhaseId, colors: FireworkColors = THEME): string {
  return colors.phase[id];
}
