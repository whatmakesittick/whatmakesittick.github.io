import type { MaterialFinish } from '@core/scene/materials';
import { THEME } from '../theme';

const PAINT = { roughness: 0.58, metalness: 0.18, envMapIntensity: 0.8 } as const;
const STEEL = { roughness: 0.34, metalness: 0.82, envMapIntensity: 1.1 } as const;
const WET = { roughness: 0.28, metalness: 0.55, envMapIntensity: 1.2 } as const;
const SOIL = { roughness: 0.94, metalness: 0, envMapIntensity: 0.2 } as const;
const MINERAL = { roughness: 0.88, metalness: 0, envMapIntensity: 0.35 } as const;
const GLOW = { roughness: 0.4, metalness: 0, emissiveIntensity: 2.4 } as const;

export const FINISH = {
  headPaint: { ...PAINT, color: THEME.headPaint, vertexColors: true },
  headWorn: { ...STEEL, color: THEME.bareSteel, roughness: 0.3 },
  toolSteel: { ...STEEL, color: THEME.bareSteel, roughness: 0.24, metalness: 0.9 },
  carbide: { ...STEEL, color: '#5c6065', roughness: 0.3 },
  mud: { ...WET, color: THEME.mud, metalness: 0.05, roughness: 0.45 },
  shieldSteel: { ...STEEL, color: THEME.shieldSteel, roughness: 0.46, metalness: 0.7 },
  weld: { ...STEEL, color: '#55595d', roughness: 0.6, metalness: 0.6 },
  machinePaint: { ...PAINT, color: '#c9cdd0' },
  machineDark: { ...PAINT, color: '#2c3034', roughness: 0.62 },
  safetyYellow: { ...PAINT, color: '#d8a92b' },
  jackRod: { ...STEEL, color: THEME.jackRod, roughness: 0.12, metalness: 1 },
  jackCylinder: { ...PAINT, color: '#41474d', roughness: 0.7, metalness: 0.4 },
  hose: { color: '#1d1e20', roughness: 0.7, metalness: 0, envMapIntensity: 0.5 },
  concrete: { ...MINERAL, color: THEME.concrete, vertexColors: true },
  gasket: { color: THEME.gasket, roughness: 0.75, metalness: 0, envMapIntensity: 0.3 },
  slurry: { ...WET, color: THEME.slurry, metalness: 0, roughness: 0.22 },
  grout: { ...MINERAL, color: THEME.grout },
  grease: { ...WET, color: THEME.grease, metalness: 0.1, roughness: 0.25 },
  water: { color: THEME.water, roughness: 0.15, metalness: 0, envMapIntensity: 1 },
  riverSurface: {
    color: THEME.riverSurface,
    roughness: 0.08,
    metalness: 0.1,
    envMapIntensity: 1.4,
  },
  crust: { ...SOIL, color: THEME.crust },
  silt: { ...SOIL, color: THEME.silt },
  sand: { ...SOIL, color: THEME.sand },
  clay: { ...SOIL, color: THEME.clay },
  strengthened: { ...SOIL, color: THEME.strengthened },
  cutFace: { ...SOIL, color: THEME.cutFace },
  shaftConcrete: { ...MINERAL, color: THEME.shaftConcrete },
  portalRed: { ...PAINT, color: THEME.portalRed, roughness: 0.5 },
  turf: { ...SOIL, color: THEME.turf },
  fence: { ...PAINT, color: THEME.fence, roughness: 0.5 },
  lamp: { ...GLOW, color: THEME.lampWarm, emissive: THEME.lampWarm },
  hullPaint: { ...PAINT, color: '#2f3a44' },
} as const satisfies Record<string, MaterialFinish>;

export type FinishId = keyof typeof FINISH;
