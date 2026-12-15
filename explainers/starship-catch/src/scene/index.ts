import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import type { StarshipCatchStore } from '../state';
import { bindStore } from './bindings';
import { StarshipCatchController } from './controller';
import { starshipCatchLight } from './lighting';
import { LABEL_PRIORITY } from './partInfo';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountStarshipCatchScene(
  shell: SceneShell,
  store: StarshipCatchStore,
): Promise<() => void> {
  const restoreLight = starshipCatchLight(shell.lighting);
  const starship = new StarshipCatchController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => starship.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    starship.dispose();
    restoreLight();
  };
  try {
    const unbind = await bindStore(store, { starship, labelVisibility, ...shell });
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
