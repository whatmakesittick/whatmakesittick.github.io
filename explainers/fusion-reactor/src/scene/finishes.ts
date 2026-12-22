import type { MaterialFinish } from '@core/scene/materials';
import { DoubleSide } from 'three';

const METAL = { metalness: 0.85, roughness: 0.38, envMapIntensity: 1.1 } as const;

export const FINISH = {
  magnetSteel: { ...METAL, color: '#cfcbc1', roughness: 0.3 },
  magnetPlate: { ...METAL, color: '#85817a', roughness: 0.42 },
  coilSteel: { ...METAL, color: '#5d5953', roughness: 0.52 },
  strapSteel: { ...METAL, color: '#8f8a80', roughness: 0.4 },
  portSteel: { ...METAL, color: '#6b675f', roughness: 0.45 },
  darkSteel: { ...METAL, color: '#5b5751', roughness: 0.46 },
  coreSteel: { ...METAL, color: '#6f6b64', roughness: 0.42 },
  copper: { ...METAL, color: '#c07a45', roughness: 0.32, metalness: 0.9 },
  copperCut: { color: '#c67e4a', metalness: 0.45, roughness: 0.5, side: DoubleSide },
  brass: { color: '#d3aa52', metalness: 0.5, roughness: 0.42, side: DoubleSide },
  filling: { color: '#3b3630', metalness: 0.2, roughness: 0.85, side: DoubleSide },
  vessel: { ...METAL, color: '#5a5650', roughness: 0.42, side: DoubleSide },
  tungsten: {
    color: '#4c4b4d',
    metalness: 0.6,
    roughness: 0.46,
    envMapIntensity: 0.6,
    side: DoubleSide,
  },
  chamber: {
    color: '#353437',
    metalness: 0.5,
    roughness: 0.55,
    envMapIntensity: 0.5,
    side: DoubleSide,
  },
  cryostat: { ...METAL, color: '#98958e', roughness: 0.4, flatShading: true },
  cryostatDark: { color: '#25211d', metalness: 0.4, roughness: 0.6 },
  cloth: { color: '#e3d6bd', metalness: 0, roughness: 0.85 },
} as const satisfies Record<string, MaterialFinish>;

export type FinishName = keyof typeof FINISH;
