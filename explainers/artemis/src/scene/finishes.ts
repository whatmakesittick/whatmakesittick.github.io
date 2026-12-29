import type { MaterialFinish } from '@core/scene/materials';
import { FIRE, GROUND } from '../theme';

const mixed = { vertexColors: true, color: '#ffffff' } as const;

export const FINISHES = {
  foam: { color: '#ffffff', roughness: 0.94, metalness: 0 },
  paint: { color: '#ffffff', roughness: 0.52, metalness: 0 },
  parts: { ...mixed, roughness: 0.6, metalness: 0.05 },
  inside: { ...mixed, roughness: 0.58, metalness: 0.12 },
  metal: { ...mixed, roughness: 0.34, metalness: 0.85 },
  nozzle: { ...mixed, roughness: 0.42, metalness: 0.75 },
  scorched: { ...mixed, roughness: 0.95, metalness: 0 },
  tiles: { color: '#ffffff', roughness: 0.38, metalness: 0.55 },
  wing: { color: '#ffffff', roughness: 0.28, metalness: 0.35 },
  steel: { ...mixed, roughness: 0.72, metalness: 0.25 },
  concrete: { ...mixed, roughness: 0.95, metalness: 0 },
  ember: { color: '#120c0a', emissive: FIRE.middle, emissiveIntensity: 2, roughness: 1 },
  ground: { color: GROUND.concrete, roughness: 0.96, metalness: 0 },
} as const satisfies Record<string, MaterialFinish>;
