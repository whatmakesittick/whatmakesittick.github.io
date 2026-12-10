import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { MachineId, PhaseId } from './ids';

export interface CoffeeColors {
  build: string;
  rise: string;
  brew: string;
  end: string;
  mokaTone: string;
  dripTone: string;
  espressoTone: string;
  coldWater: string;
  hotWater: string;
  coffee: string;
  crema: string;
  steam: string;
  heaterGlow: string;
  cutFace: string;
  counter: string;
  wall: string;
}

export const SCHEME_COLORS: Readonly<Record<Scheme, CoffeeColors>> = {
  dark: {
    build: '#e8a54b',
    rise: '#5fa8d3',
    brew: '#c98a5a',
    end: '#9aa3ad',
    mokaTone: '#d9a441',
    dripTone: '#5fb3a8',
    espressoTone: '#d0704a',
    coldWater: '#9fd4f0',
    hotWater: '#f0a868',
    coffee: '#5a3520',
    crema: '#c08a52',
    steam: '#e8edf2',
    heaterGlow: '#ff6a2a',
    cutFace: '#c9c2b6',
    counter: '#3a3631',
    wall: '#22262b',
  },
  light: {
    build: '#a8680f',
    rise: '#2a77a8',
    brew: '#8a5530',
    end: '#5f6873',
    mokaTone: '#9a6a12',
    dripTone: '#2f8077',
    espressoTone: '#a24a26',
    coldWater: '#3d93c4',
    hotWater: '#d07a34',
    coffee: '#4a2a18',
    crema: '#a8723e',
    steam: '#9aa6b2',
    heaterGlow: '#ff6a2a',
    cutFace: '#8f877b',
    counter: '#d9d2c5',
    wall: '#ebe8e1',
  },
};

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };

export const PHASE_TONES: Readonly<Record<PhaseId, string>> = {
  build: THEME.build,
  rise: THEME.rise,
  brew: THEME.brew,
  end: THEME.end,
};

export const MACHINE_TONES: Readonly<Record<MachineId, string>> = {
  moka: THEME.mokaTone,
  drip: THEME.dripTone,
  espresso: THEME.espressoTone,
};
