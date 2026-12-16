import type { MeshStandardMaterial } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { TOWER } from '../../../model/layout';
import { materialOf } from '../context';
import { FLAME_GAIN, flameLit } from '../flameLight';
import type { MaterialGroup, PartContext } from '../context';
import { weathered } from './weathering';
import type { Weather } from './weathering';

const PAINT = { roughness: 0.62, metalness: 0.12, envMapIntensity: 0.9 } as const;
const STEEL = { roughness: 0.36, metalness: 0.78, envMapIntensity: 1.1 } as const;
const ARM_PAINT = {
  ...PAINT,
  color: '#4f565f',
  roughness: 0.56,
  envMapIntensity: 0.95,
  vertexColors: true,
} as const;
const GHOST = { transparent: true, opacity: 0.25, depthWrite: false } as const;

export const FINISH = {
  lattice: { ...PAINT, color: '#aeb2b4' },
  column: { ...PAINT, color: '#a9adaf' },
  cladding: { color: '#1f2124', roughness: 0.46, metalness: 0.32, envMapIntensity: 1.2 },
  bright: { ...STEEL, color: '#8e9297' },
  arm: { ...ARM_PAINT },
  carriage: { ...ARM_PAINT, color: '#434950' },
  padOneArm: {
    ...PAINT,
    color: '#a7acb0',
    roughness: 0.55,
    envMapIntensity: 0.65,
    vertexColors: true,
  },
  beam: { ...STEEL, color: '#353a3f', metalness: 0.74, roughness: 0.34 },
  machine: {
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.32,
    metalness: 0.7,
    envMapIntensity: 1.2,
  },
  concrete: { color: '#a8a398', roughness: 0.92, metalness: 0, envMapIntensity: 0.4 },
  frame: { ...PAINT, color: '#b4b8ba' },
} as const satisfies Record<string, MaterialFinish>;

const LATTICE_WEATHER: Weather = {
  mottle: 0.22,
  streak: 0.45,
  under: 0.25,
  base: 0.45,
  scuff: 0.08,
  grain: 0.15,
};
const STEEL_WEATHER: Weather = {
  mottle: 0.14,
  streak: 0.25,
  under: 0.4,
  base: 0.3,
  scuff: 0,
  grain: 0.2,
};

const ARM_WEATHER: Weather = {
  ...LATTICE_WEATHER,
  under: 0.8,
  base: 0,
  scuff: 0.14,
  bare: 0.075,
  flame: FLAME_GAIN.darkPaint,
  neutral: 0.55,
};

const WEATHER = new Map<MaterialFinish, Weather>([
  [FINISH.lattice, LATTICE_WEATHER],
  [FINISH.column, { ...LATTICE_WEATHER, splice: TOWER.height / TOWER.modules }],
  [FINISH.frame, { ...LATTICE_WEATHER, under: 0.5, base: 0 }],
  [FINISH.arm, { ...ARM_WEATHER, tip: true }],
  [FINISH.carriage, ARM_WEATHER],
  [FINISH.padOneArm, { ...LATTICE_WEATHER, under: 0.75, base: 0, scuff: 0.1, tip: true }],
  [FINISH.cladding, { ...LATTICE_WEATHER, mottle: 0.15, streak: 0.3, under: 0, ribs: 0.35 }],
  [FINISH.bright, STEEL_WEATHER],
  [FINISH.beam, { ...STEEL_WEATHER, under: 0.6, base: 0, tip: true }],
  [FINISH.concrete, { ...LATTICE_WEATHER, mottle: 0.3, under: 0, base: 0.5 }],
]);

export const GHOSTS = new Map<MaterialFinish, MaterialFinish>(
  [FINISH.lattice, FINISH.column, FINISH.cladding, FINISH.bright].map((finish) => {
    const ghost = { ...finish, ...GHOST };
    const weather = WEATHER.get(finish);
    if (weather) WEATHER.set(ghost, weather);
    return [finish, ghost];
  }),
);

export function paint(
  context: PartContext,
  group: MaterialGroup,
  finish: MaterialFinish,
): MeshStandardMaterial {
  const material = materialOf(context, group, finish);
  material.envMap = context.environment;
  const weather = WEATHER.get(finish);
  return weather ? weathered(material, weather) : flameLit(material, FLAME_GAIN.paint);
}
