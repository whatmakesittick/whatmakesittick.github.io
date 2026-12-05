import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneOptions, SceneShell } from '@core/scene/shell';
import { mountSound } from '../audio';
import type { WhaleStore } from '../state';
import { THEME } from '../theme';
import { bindStore } from './bindings';
import { WhaleController } from './controller';
import { LABEL_PRIORITY } from './partInfo';

export { bindStore } from './bindings';
export type { SceneTargets } from './bindings';
export { WhaleController } from './controller';

const CAMERA_NEAR = 0.1;
const CAMERA_FAR = 4000;
const CAMERA_MIN_DISTANCE = 2;
const CAMERA_MAX_DISTANCE = 160;
const FOG_NEAR = 40;
const FOG_FAR = 400;

// Swap this block for the modeller's SCENE_OPTIONS at integration.
export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.sceneBackground,
  fog: { color: THEME.sceneBackground, near: FOG_NEAR, far: FOG_FAR },
  stage: false,
  camera: {
    near: CAMERA_NEAR,
    far: CAMERA_FAR,
    distance: { min: CAMERA_MIN_DISTANCE, max: CAMERA_MAX_DISTANCE },
  },
  gaugeSide: 'right',
};

export async function mountWhaleScene(shell: SceneShell, store: WhaleStore): Promise<() => void> {
  const whale = new WhaleController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => whale.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const unbind = await bindStore(store, { whale, labelVisibility, ...shell });
  const stopSound = mountSound(store, shell.onFrame);
  return () => {
    stopSound();
    removeFrame();
    labelVisibility.dispose();
    unbind();
    whale.dispose();
  };
}
