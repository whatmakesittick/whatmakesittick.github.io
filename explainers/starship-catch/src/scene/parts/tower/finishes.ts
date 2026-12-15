import type { MeshStandardMaterial } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { materialOf } from '../context';
import type { MaterialGroup, PartContext } from '../context';

const PAINT = { roughness: 0.6, metalness: 0.1, envMapIntensity: 1 } as const;
const GHOST = { transparent: true, opacity: 0.25, depthWrite: false } as const;

export const FINISH = {
  lattice: { ...PAINT, color: '#7a7f86' },
  cladding: { color: '#575d65', roughness: 0.42, metalness: 0.4, envMapIntensity: 2 },
  bright: { color: '#b9bdc2', roughness: 0.32, metalness: 0.85, envMapIntensity: 1.3 },
  arm: { ...PAINT, color: '#8a8f96' },
  beam: { color: '#4a5d73', roughness: 0.5, metalness: 0.2, envMapIntensity: 1.1 },
  machine: {
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.4,
    metalness: 0.35,
    envMapIntensity: 1.2,
  },
  concrete: { color: '#a8a398', roughness: 0.92, metalness: 0, envMapIntensity: 0.4 },
  frame: { ...PAINT, color: '#6b7077' },
} as const satisfies Record<string, MaterialFinish>;

export const GHOSTS = new Map<MaterialFinish, MaterialFinish>(
  [FINISH.lattice, FINISH.cladding, FINISH.bright].map((finish) => [
    finish,
    { ...finish, ...GHOST },
  ]),
);

export function paint(
  context: PartContext,
  group: MaterialGroup,
  finish: MaterialFinish,
): MeshStandardMaterial {
  const material = materialOf(context, group, finish);
  material.envMap = context.environment;
  return material;
}
