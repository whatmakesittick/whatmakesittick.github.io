import { THEME as CORE_THEME } from '@core/theme';
import type { PhaseId } from './ids';

export const THEME = {
  ...CORE_THEME,
  sceneBackground: '#02060c',
  seaSurface: '#3f9bc4',
  seaShallow: '#1f6f99',
  seaTwilight: '#0b2a47',
  seaMidnight: '#02060c',
  skin: '#4a4f57',
  skinBelly: '#8d9199',
  mouthWhite: '#e6e3dc',
  organ: '#e0a458',
  oil: '#f0cf8e',
  lung: '#d98b94',
  heart: '#b3363f',
  bone: '#e8e1cf',
  click: '#9fe3f5',
  echo: '#f2c94c',
  squid: '#c86a74',
  calf: '#5a606a',
  breathe: '#6fb7d9',
  descend: '#3f7fc4',
  hunt: '#9a6fd1',
  ascend: '#e0a458',
} as const;

export const PHASE_TONES: Readonly<Record<PhaseId, string>> = {
  breathe: THEME.breathe,
  descend: THEME.descend,
  hunt: THEME.hunt,
  ascend: THEME.ascend,
};
