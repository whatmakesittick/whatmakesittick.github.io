import type { MaterialFinish } from '@core/scene/materials';
import { BackSide, DoubleSide } from 'three';

export const FINISH = {
  collar: { color: '#8d6a3e', roughness: 0.95 },
  cord: { color: '#c7a871', roughness: 0.95 },
  filler: { color: '#120f0d', roughness: 1, side: DoubleSide },
  lining: { color: '#a07c4c', roughness: 0.95, side: BackSide },
  sheet: { color: '#c2a271', roughness: 0.95 },
  brass: { color: '#a5803f', metalness: 0.9, roughness: 0.36 },
  tubeOutside: { color: '#3d3a38', roughness: 0.62, metalness: 0.1 },
  tubeInside: { color: '#4a443e', roughness: 0.9, side: BackSide },
  tubeCut: { color: '#8a8178', roughness: 0.8, side: DoubleSide },
  plug: { color: '#7a5c38', roughness: 0.9 },
  charge: { color: '#35302b', roughness: 1 },
  timber: { color: '#15120f', roughness: 1, envMapIntensity: 0.4 },
  cloth: { color: '#0b0d12', roughness: 1, envMapIntensity: 0.4 },
} as const satisfies Record<string, MaterialFinish>;
