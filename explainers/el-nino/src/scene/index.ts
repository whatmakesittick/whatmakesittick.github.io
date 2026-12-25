import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import { LABEL_PRIORITY } from '../ids';
import type { ElNinoStore } from '../state';
import { bindStore } from './bindings';
import { ElNinoController } from './controller';
import { elNinoLight } from './lighting';
import { PresentLabels } from './presentLabels';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountElNinoScene(shell: SceneShell, store: ElNinoStore): Promise<() => void> {
  const elNino = new ElNinoController(shell);
  const restoreLight = elNinoLight(shell.lighting, shell.scene);
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const presentLabels = new PresentLabels(labelVisibility);
  const refreshLabels = () => presentLabels.refresh(store.getState(), elNino.small);
  refreshLabels();
  const removeFrame = shell.onFrame((deltaSeconds) => {
    refreshLabels();
    return elNino.update(deltaSeconds);
  });
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    restoreLight();
    elNino.dispose();
  };
  try {
    const unbind = await bindStore(store, { ...shell, elNino, labelVisibility: presentLabels });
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
