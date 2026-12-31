import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { SceneOptions } from '@core/scene/shell';
import { SKY } from '../theme';
import { FIELD_DEG, PLANES } from './framing';

export const SCENE_OPTIONS: SceneOptions = {
  background: SKY.room,
  stage: false,
  gaugeSide: 'right',
  camera: { fov: FIELD_DEG, ...PLANES.ground, maxPolarAngle: Math.PI, floorMargin: 0 },
  highlight: { undimmed: [UNDIMMED_GROUP] },
};
