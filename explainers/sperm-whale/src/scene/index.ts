import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import { mountSound } from '../audio';
import type { WhaleStore } from '../state';
import { bindStore } from './bindings';
import { WhaleController } from './controller';
import { spermWhaleLight } from './lighting';
import { LABEL_PRIORITY } from './partInfo';

export { bindStore } from './bindings';
export type { SceneTargets } from './bindings';
export { WhaleController } from './controller';
export { SCENE_OPTIONS } from './sceneOptions';

export async function mountWhaleScene(shell: SceneShell, store: WhaleStore): Promise<() => void> {
  const restoreLight = spermWhaleLight(shell.lighting);
  const whale = new WhaleController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => whale.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const stopSound = mountSound(store, shell.onFrame);
  const release = () => {
    stopSound();
    removeFrame();
    labelVisibility.dispose();
    whale.dispose();
    restoreLight();
  };
  try {
    const unbind = await bindStore(store, { whale, labelVisibility, ...shell });
    await yieldToMain();
    return () => {
      unbind();
      release();
    };
  } catch (error) {
    release();
    throw error;
  }
}
