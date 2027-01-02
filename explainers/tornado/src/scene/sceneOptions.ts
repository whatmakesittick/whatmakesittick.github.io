import type { SceneOptions } from '@core/scene/shell';
import { PART_IDS } from '../ids';
import { CAMERA } from '../model/pose';
import { ROOM } from '../theme';

export const SCENE_OPTIONS: SceneOptions = {
  background: ROOM.dark,
  stage: false,
  gaugeSide: 'right',
  camera: {
    fov: CAMERA.fov,
    near: CAMERA.near,
    far: CAMERA.far,
    maxPolarAngle: Math.PI,
    floorMargin: 0,
  },
  highlight: { undimmed: PART_IDS },
  filmed: true,
};
