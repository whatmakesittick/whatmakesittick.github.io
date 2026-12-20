import { THEME as CORE_THEME, activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { ActuatorDesignId, PhaseId } from './ids';

export interface HumanoidRobotColors {
  phase: Readonly<Record<PhaseId, string>>;
  design: Readonly<Record<ActuatorDesignId, string>>;
  shell: string;
  satinBlack: string;
  aluminium: string;
  fixtureSteel: string;
  hoistOrange: string;
  hall: string;
  hallFloor: string;
  lightPool: string;
  weight: string;
  centreOfPressure: string;
  centreOfMass: string;
  groundForce: string;
  kneePush: string;
  squeeze: string;
  visor: string;
}

export const SCHEME_COLORS: Readonly<Record<Scheme, HumanoidRobotColors>> = {
  dark: {
    phase: {
      walk: '#6fa8dc',
      settle: '#b39ddb',
      reach: '#e8c25a',
      seat: '#f2a33a',
      release: '#8fcf7f',
      stepBack: '#a8b3bf',
      wake: '#5fd4e8',
    },
    design: {
      rotary20: '#c9c23a',
      rotary110: '#a8e0a0',
      rotary180: '#f29a38',
      linear500: '#3fb760',
      linear3900: '#e2463c',
      linear8000: '#9b5de5',
    },
    shell: '#ece6dc',
    satinBlack: '#1b1c1e',
    aluminium: '#b8bcc2',
    fixtureSteel: '#5b6168',
    hoistOrange: '#e8772e',
    hall: '#121316',
    hallFloor: '#1a1b1e',
    lightPool: '#ffc98a',
    weight: '#e8e4dc',
    centreOfPressure: '#ff5d8f',
    centreOfMass: '#ffe066',
    groundForce: '#ff7aa2',
    kneePush: '#c7a6ff',
    squeeze: '#7fe3c4',
    visor: '#38e8ff',
  },
  light: {
    phase: {
      walk: '#2f74b5',
      settle: '#7e5fb8',
      reach: '#c79a1f',
      seat: '#d9822b',
      release: '#4f9a3f',
      stepBack: '#6b7785',
      wake: '#1d9bb3',
    },
    design: {
      rotary20: '#a99f1c',
      rotary110: '#6fba67',
      rotary180: '#e0801e',
      linear500: '#2a9a4a',
      linear3900: '#cc3329',
      linear8000: '#7d3fd0',
    },
    shell: '#f4f1eb',
    satinBlack: '#202124',
    aluminium: '#a9aeb5',
    fixtureSteel: '#6b7178',
    hoistOrange: '#e06a1f',
    hall: '#c9ccd0',
    hallFloor: '#a9adb2',
    lightPool: '#fff1d6',
    weight: '#3b3f46',
    centreOfPressure: '#e0336b',
    centreOfMass: '#c99700',
    groundForce: '#d94f7f',
    kneePush: '#8f5ad6',
    squeeze: '#1f9e7a',
    visor: '#00b8d9',
  },
};

export function schemeColors(scheme: Scheme): HumanoidRobotColors {
  return SCHEME_COLORS[scheme];
}

export const THEME = { ...CORE_THEME, ...SCHEME_COLORS[activeScheme()] };

export function phaseTone(id: PhaseId, colors: HumanoidRobotColors = THEME): string {
  return colors.phase[id];
}

export function designTone(id: ActuatorDesignId, colors: HumanoidRobotColors = THEME): string {
  return colors.design[id];
}
