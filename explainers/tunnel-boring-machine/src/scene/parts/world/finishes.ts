import { DoubleSide } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { FINISH } from '../../finishes';

const BASE = '#ffffff';

export const WORLD_FINISH = {
  cut: { ...FINISH.cutFace, color: BASE },
  surface: { ...FINISH.crust, color: BASE },
  water: { ...FINISH.riverSurface, color: BASE },
  shaft: { ...FINISH.shaftConcrete, side: DoubleSide },
  ship: { ...FINISH.hullPaint, color: BASE, vertexColors: true },
  town: { ...FINISH.shaftConcrete, color: BASE, vertexColors: true },
} as const satisfies Record<string, MaterialFinish>;
