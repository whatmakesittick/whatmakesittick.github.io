import type { MaterialFinish } from '@core/scene/materials';
import { THEME } from '../../../theme';
import { FINISH } from '../../finishes';

export const SHIELD_FINISH = {
  tool: { ...FINISH.toolSteel, vertexColors: true },
  skin: { ...FINISH.shieldSteel, vertexColors: true },
  drive: { ...FINISH.machinePaint, color: '#8f969c', roughness: 0.5, metalness: 0.45 },
  air: {
    color: THEME.feedFlow,
    roughness: 0.1,
    metalness: 0,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  },
} as const satisfies Record<string, MaterialFinish>;
