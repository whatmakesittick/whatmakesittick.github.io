import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { PhaseId } from './ids';

export interface FusionReactorColors {
  phase: Readonly<Record<PhaseId, string>>;
  plasmaEdge: string;
  fieldLine: string;
  ion: string;
  electron: string;
  helium: string;
  neutron: string;
  wallHit: string;
}

export const SCHEME_COLORS: Readonly<Record<Scheme, FusionReactorColors>> = {
  dark: {
    phase: {
      field: '#8f9aa6',
      breakdown: '#e86fc0',
      twist: '#a888ee',
      heat: '#7d8cf2',
      burn: '#efe6ff',
      end: '#a3968a',
    },
    plasmaEdge: '#8f7dff',
    fieldLine: '#e0c072',
    ion: '#ff8a5c',
    electron: '#5cc8ff',
    helium: '#ffd35c',
    neutron: '#f4f4f0',
    wallHit: '#ff6a2e',
  },
  light: {
    phase: {
      field: '#63707d',
      breakdown: '#c23a97',
      twist: '#7a52cc',
      heat: '#4456c9',
      burn: '#9a7bd6',
      end: '#7d6f62',
    },
    plasmaEdge: '#8f7dff',
    fieldLine: '#8f6a14',
    ion: '#d9481c',
    electron: '#0f7fc0',
    helium: '#b98500',
    neutron: '#33353a',
    wallHit: '#e04a12',
  },
};

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };

export function phaseTone(id: PhaseId, colors: FusionReactorColors = THEME): string {
  return colors.phase[id];
}
