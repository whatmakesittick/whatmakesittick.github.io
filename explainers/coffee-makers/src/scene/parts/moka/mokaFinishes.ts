import { Color } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { PALETTE } from '../../finishes';

const CAST_LIGHTEN = 0.3;
const castColor = new Color(PALETTE.inside).lerp(new Color(PALETTE.aluminium), CAST_LIGHTEN);

export const MOKA_FINISHES = {
  body: { color: PALETTE.aluminium, roughness: 0.2, metalness: 0.8, envMapIntensity: 3 },
  cast: { color: castColor, roughness: 0.88, metalness: 0.25 },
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
