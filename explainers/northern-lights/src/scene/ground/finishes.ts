import { SNOW } from '../../theme';

export const KIND = {
  matte: 0,
  snow: 1,
  log: 2,
  rock: 3,
  window: 4,
  screen: 5,
  lamp: 6,
  metal: 7,
} as const;

export interface Skin {
  readonly tone: string;
  readonly kind: (typeof KIND)[keyof typeof KIND];
}

export const SKINS = {
  snow: { tone: SNOW.lit, kind: KIND.snow },
  log: { tone: SNOW.log, kind: KIND.log },
  plank: { tone: '#3b2a1f', kind: KIND.matte },
  frame: { tone: '#7a6a58', kind: KIND.matte },
  pipe: { tone: '#3a3c40', kind: KIND.metal },
  rock: { tone: SNOW.boulder, kind: KIND.rock },
  window: { tone: SNOW.window, kind: KIND.window },
  leg: { tone: '#4a4d52', kind: KIND.metal },
  body: { tone: '#1c1d20', kind: KIND.metal },
  grip: { tone: '#101113', kind: KIND.matte },
  screen: { tone: '#101418', kind: KIND.screen },
  lamp: { tone: '#ff3b2a', kind: KIND.lamp },
} as const satisfies Record<string, Skin>;
