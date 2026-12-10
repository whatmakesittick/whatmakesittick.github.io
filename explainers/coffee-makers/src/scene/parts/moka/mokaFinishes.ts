import type { MaterialFinish } from '@core/scene/materials';
import { PALETTE } from '../../finishes';

export const MOKA_FINISHES = {
  body: { color: PALETTE.aluminium, roughness: 0.17, metalness: 1, envMapIntensity: 2.8 },
  cast: { color: PALETTE.inside, roughness: 0.92, metalness: 0.45 },
  bakelite: { color: PALETTE.bakelite, roughness: 0.16, metalness: 0, envMapIntensity: 1.1 },
  bubble: {
    color: '#f2f8fb',
    roughness: 0.08,
    metalness: 0,
    envMapIntensity: 1.6,
    transparent: true,
    opacity: 0.8,
  },
} as const satisfies Record<string, MaterialFinish>;
