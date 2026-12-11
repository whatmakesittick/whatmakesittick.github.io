import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import { mountSound } from '../audio/bindSound';
import type { PipeOrganStore } from '../state';
import { bindStore } from './bindings';
import { PipeOrganController } from './controller';
import { pipeOrganLight } from './lighting';
import { LABEL_PRIORITY } from './partInfo';
import { SCENE_OPTIONS } from './sceneOptions';

export { SCENE_OPTIONS };

export async function mountPipeOrganScene(
  shell: SceneShell,
  store: PipeOrganStore,
): Promise<() => void> {
  const restoreLight = pipeOrganLight(shell.lighting);
  const organ = new PipeOrganController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => organ.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    organ.dispose();
    restoreLight();
  };
  try {
    const unbind = await bindStore(store, { organ, labelVisibility, ...shell });
    const stopSound = mountSound(store);
    await yieldToMain();
    return () => {
      stopSound();
      unbind();
      release();
    };
  } catch (error) {
    release();
    throw error;
  }
}
