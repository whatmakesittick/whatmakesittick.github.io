import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { SceneOptions } from '@core/scene/shell';
import { SPACE } from '../theme';
import { FIELD_DEG, PLANES } from './framing';

export const SCENE_OPTIONS: SceneOptions = {
  background: SPACE.room,
  stage: false,
  gaugeSide: 'right',
  camera: { fov: FIELD_DEG, ...PLANES.space, maxPolarAngle: Math.PI, floorMargin: 0 },
  highlight: { undimmed: [UNDIMMED_GROUP] },
};
