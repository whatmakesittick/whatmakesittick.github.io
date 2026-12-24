import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import { LABEL_PRIORITY } from '../ids';
import type { FireworkStore } from '../state';
import { bindStore } from './bindings';
import { FireworkController } from './controller';
import { PresentLabels } from './presentLabels';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountFireworkScene(
  shell: SceneShell,
  store: FireworkStore,
): Promise<() => void> {
  const firework = new FireworkController(shell);
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const presentLabels = new PresentLabels(labelVisibility);
  const removeFrame = shell.onFrame((deltaSeconds) => {
    const moving = firework.update(deltaSeconds);
    presentLabels.refresh(firework.shown);
    return moving;
  });
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    firework.dispose();
  };
  try {
    const unbind = await bindStore(store, {
      ...shell,
      firework,
      labelVisibility: presentLabels,
    });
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
