import type { SceneShell } from '@core/scene/shell';
import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { HoverboardStore } from '../state';
import { bindStore } from './bindings';
import { HoverboardController } from './controller';
import { flyingHoverboardLight } from './lighting';
import { LABEL_PRIORITY } from './partInfo';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountHoverboardScene(
  shell: SceneShell,
  store: HoverboardStore,
): Promise<() => void> {
  const restoreLight = flyingHoverboardLight(shell.lighting);
  const board = new HoverboardController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => board.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    board.release();
    restoreLight();
  };
  try {
    const unbind = await bindStore(store, { board, labelVisibility, ...shell });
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
