import { DoubleSide } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { MARKERS } from '../theme';

export const FINISHES = {
  land: { color: '#ffffff', roughness: 0.92, metalness: 0 },
  town: { color: '#ffffff', roughness: 0.8, metalness: 0, vertexColors: true, flatShading: true },
  otherSea: { color: '#1b4a68', roughness: 0.85, metalness: 0 },
  float: { color: '#ffffff', roughness: 0.34, metalness: 0, vertexColors: true },
  fish: { color: MARKERS.fish, roughness: 0.26, metalness: 0.45, vertexColors: true },
  buoy: { color: MARKERS.buoy, roughness: 0.38, metalness: 0 },
  mast: { color: '#e8edf0', roughness: 0.4, metalness: 0.35, side: DoubleSide },
  argo: { color: MARKERS.argo, roughness: 0.35, metalness: 0.05 },
  dark: { color: '#1c222b', roughness: 0.45, metalness: 0.4 },
  gold: { color: '#e2b04c', roughness: 0.3, metalness: 0.85 },
  panel: { color: '#2a4d9c', roughness: 0.5, metalness: 0.1, side: DoubleSide },
} as const satisfies Record<string, MaterialFinish>;
