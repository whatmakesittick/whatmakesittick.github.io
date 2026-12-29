import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import { PART_IDS } from '../ids';
import type { ArtemisStore } from '../state';
import { bindStore } from './bindings';
import { ArtemisController } from './controller';
import { artemisLight } from './lighting';
import { PresentLabels } from './presentLabels';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountArtemisScene(
  shell: SceneShell,
  store: ArtemisStore,
): Promise<() => void> {
  const artemis = new ArtemisController(shell);
  const restoreLight = artemisLight(shell.lighting, shell.scene, shell.viewport.renderer);
  const labelVisibility = createLabelVisibility(shell, PART_IDS);
  const presentLabels = new PresentLabels(labelVisibility);
  const removeFrame = shell.onFrame((deltaSeconds) => {
    const moving = artemis.update(deltaSeconds);
    presentLabels.refresh(artemis.shown);
    return moving;
  });
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    restoreLight();
    artemis.dispose();
  };
  try {
    const unbind = await bindStore(store, { ...shell, artemis, labelVisibility: presentLabels });
    presentLabels.refresh(artemis.shown);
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
