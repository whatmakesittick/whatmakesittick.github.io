import type { MaterialFinish } from '@core/scene/materials';
import { THEME } from '../theme';

const CLEAR_COAT = { roughness: 0.2, metalness: 0, envMapIntensity: 1.3 } as const;
const SATIN = { roughness: 0.5, metalness: 0.12, envMapIntensity: 0.75 } as const;
const METAL = { roughness: 0.32, metalness: 0.9, envMapIntensity: 1.1 } as const;
const PAINT = { roughness: 0.55, metalness: 0.15, envMapIntensity: 0.8 } as const;
const SOFT = { roughness: 0.82, metalness: 0, envMapIntensity: 0.35 } as const;

export const FINISH = {
  shell: { ...CLEAR_COAT, color: THEME.shell },
  satinBlack: { ...SATIN, color: THEME.satinBlack },
  glossBlack: { ...SATIN, color: THEME.satinBlack, roughness: 0.16, envMapIntensity: 1.2 },
  visorGlass: { color: '#060709', roughness: 0.05, metalness: 0.4, envMapIntensity: 1.7 },
  machinedAluminium: { ...METAL, color: THEME.aluminium, roughness: 0.26 },
  blastedAluminium: { ...METAL, color: THEME.aluminium, roughness: 0.55, metalness: 0.75 },
  darkSteel: { ...METAL, color: '#3b3e43', roughness: 0.38 },
  brightRod: { ...METAL, color: '#dfe2e6', roughness: 0.1, metalness: 1, envMapIntensity: 1.4 },
  fingertipPad: { ...SOFT, color: '#141518', roughness: 0.88 },
  cableSheath: { ...SOFT, color: '#26282c', roughness: 0.62 },
  batteryHousing: { ...PAINT, color: '#2c2f34', roughness: 0.48, metalness: 0.45 },
  computerHousing: { ...METAL, color: '#33363b', roughness: 0.42, metalness: 0.65 },
  fixtureSteel: { ...PAINT, color: THEME.fixtureSteel, roughness: 0.5, metalness: 0.4 },
  hoistOrange: { ...PAINT, color: THEME.hoistOrange, roughness: 0.45 },
  safetyYellow: { ...PAINT, color: '#d9aa2a', roughness: 0.5 },
  concrete: { color: THEME.hallFloor, roughness: 0.3, metalness: 0, envMapIntensity: 0.6 },
} as const satisfies Record<string, MaterialFinish>;

export type FinishId = keyof typeof FINISH;
