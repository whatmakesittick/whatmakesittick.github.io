import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import { LABEL_PRIORITY } from '../ids';
import type { VolcanoStore } from '../state';
import { bindStore } from './bindings';
import { VolcanoController } from './controller';
import { LabelRoom } from './labelRoom';
import { volcanoLight } from './lighting';
import { PresentLabels } from './presentLabels';
import { RideCaption } from './rideCaption';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountVolcanoScene(
  shell: SceneShell,
  store: VolcanoStore,
): Promise<() => void> {
  const restoreLight = volcanoLight(shell.lighting, shell.scene, shell.viewport.renderer);
  const volcano = new VolcanoController(shell);
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const presentLabels = new PresentLabels(labelVisibility);
  const labelRoom = new LabelRoom(shell);
  const caption = new RideCaption(shell.viewport.element);
  const removeFrame = shell.onFrame((deltaSeconds) => {
    const moving = volcano.update(deltaSeconds);
    presentLabels.refresh(volcano.shown);
    labelRoom.keepClear(volcano.covers);
    caption.show(volcano.riding);
    return moving;
  });
  const release = () => {
    removeFrame();
    labelRoom.dispose();
    caption.dispose();
    labelVisibility.dispose();
    volcano.dispose();
    restoreLight();
  };
  try {
    const unbind = await bindStore(store, { ...shell, volcano, labelVisibility: presentLabels });
    presentLabels.refresh(volcano.shown);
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
