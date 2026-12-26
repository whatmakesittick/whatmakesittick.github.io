import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import { LABEL_PRIORITY } from '../model/layout';
import type { StarlinkStore } from '../state';
import { bindStore } from './bindings';
import { StarlinkController } from './controller';
import { starlinkLight } from './lighting';
import { PresentLabels } from './presentLabels';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountStarlinkScene(
  shell: SceneShell,
  store: StarlinkStore,
): Promise<() => void> {
  const starlink = new StarlinkController(shell);
  const restoreLight = starlinkLight(shell.lighting, shell.scene);
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const presentLabels = new PresentLabels(labelVisibility);
  const refreshLabels = () => presentLabels.refresh(store.getState(), starlink.small);
  refreshLabels();
  const removeFrame = shell.onFrame((deltaSeconds) => {
    refreshLabels();
    return starlink.update(deltaSeconds);
  });
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    restoreLight();
    starlink.dispose();
  };
  try {
    const unbind = await bindStore(store, { ...shell, starlink, labelVisibility: presentLabels });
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
