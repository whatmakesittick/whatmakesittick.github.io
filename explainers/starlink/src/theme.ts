import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId, StageId } from './ids';

export interface StarlinkColors {
  readonly phase: Readonly<Record<PhaseId, string>>;
  readonly stage: Readonly<Record<StageId, string>>;
  readonly light: string;
}

export const EARTH = {
  seaNight: '#0d2238',
  seaDay: '#21597c',
  shallow: '#003f4b',
  landNight: '#242d3a',
  landDay: '#6f7961',
  city: '#ffc27a',
} as const;

export const AIR = {
  room: '#04070f',
  rimNight: '#274b7c',
  rimDay: '#95cbff',
  rimDusk: '#ffaa61',
} as const;

export const DUSK = {
  top: '#0d1830',
  middle: '#243f63',
  horizon: '#e78e4b',
  rose: '#955569',
} as const;

export const MEDIA = {
  radio: '#ffe3b0',
  laser: '#9fe4ff',
  fibre: '#ff9f45',
} as const;

export const MESSAGE = {
  question: '#ffcf5a',
  answer: '#62f0b0',
} as const;

export const CRAFT = {
  body: '#dfe6ee',
  wings: '#2b3f73',
  wingGlow: '#ff9b4a',
} as const;

export const NET = {
  point: '#a9cdf5',
  inView: '#ffdf9a',
} as const;

export const WAVES = {
  weak: '#ffbf6f',
  strong: '#ffefc4',
} as const;

const PHASE_TONES: Readonly<Record<Scheme, StarlinkColors['phase']>> = {
  dark: {
    send: '#c99a4b',
    up: '#ffcf5a',
    space: '#9fe4ff',
    down: '#ffb36b',
    london: '#ff8f6b',
    back: '#62f0b0',
  },
  light: {
    send: '#7d5a12',
    up: '#7f5c00',
    space: '#1b6a8e',
    down: '#9a4d0e',
    london: '#a83c1c',
    back: '#14704c',
  },
};

const FALL_TONE: Readonly<Record<Scheme, string>> = { dark: '#ff7a5c', light: '#a8321a' };

function colorsOf(scheme: Scheme): StarlinkColors {
  const phase = PHASE_TONES[scheme];
  return {
    phase,
    stage: {
      launch: phase.up,
      climb: phase.space,
      work: phase.back,
      dodge: phase.down,
      fall: FALL_TONE[scheme],
    },
    light: phase.up,
  };
}

export const SCHEME_COLORS: Readonly<Record<Scheme, StarlinkColors>> = {
  dark: colorsOf('dark'),
  light: colorsOf('light'),
};

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };
