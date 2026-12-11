import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId } from './ids';

export interface OrganColors {
  press: string;
  wind: string;
  speak: string;
  hold: string;
  release: string;
  air: string;
  jet: string;
  wave: string;
  accentKey: string;
  oak: string;
  oakDark: string;
  pine: string;
  pipeMetal: string;
  spottedMetal: string;
  brass: string;
  leather: string;
  iron: string;
  ivory: string;
  ebony: string;
  cutFace: string;
  floor: string;
  wall: string;
}

export const SCHEME_COLORS: Readonly<Record<Scheme, OrganColors>> = {
  dark: {
    press: '#c9a24d',
    wind: '#5fa8d3',
    speak: '#e8804b',
    hold: '#8fbf6a',
    release: '#9aa3ad',
    air: '#9fd4f0',
    jet: '#d4f0ff',
    wave: '#e8a54b',
    accentKey: '#e8a54b',
    oak: '#7a5632',
    oakDark: '#4a331f',
    pine: '#c49a66',
    pipeMetal: '#c4c8cc',
    spottedMetal: '#a9aca8',
    brass: '#c9a24d',
    leather: '#d8cbb0',
    iron: '#4b5057',
    ivory: '#ece5d3',
    ebony: '#211d1a',
    cutFace: '#d9b98a',
    floor: '#34291f',
    wall: '#24221f',
  },
  light: {
    press: '#8e6612',
    wind: '#2a77a8',
    speak: '#b4531f',
    hold: '#4c7a2c',
    release: '#5f6873',
    air: '#3d93c4',
    jet: '#1f6f9e',
    wave: '#b4691a',
    accentKey: '#b4691a',
    oak: '#9a7048',
    oakDark: '#6a4a2e',
    pine: '#caa06c',
    pipeMetal: '#b6bac0',
    spottedMetal: '#989b97',
    brass: '#a8842f',
    leather: '#bfae8c',
    iron: '#5a6068',
    ivory: '#f2ecdc',
    ebony: '#2a2521',
    cutFace: '#a8845a',
    floor: '#cbbba4',
    wall: '#e6e2d9',
  },
};

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };

export const PHASE_TONES: Readonly<Record<PhaseId, string>> = {
  press: THEME.press,
  wind: THEME.wind,
  speak: THEME.speak,
  hold: THEME.hold,
  release: THEME.release,
};
