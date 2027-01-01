import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import { PART_IDS } from '../ids';
import type { EclipseStore } from '../state';
import { bindStore } from './bindings';
import { EclipseController } from './controller';
import { leaveLightToTheWorlds } from '@core/scene/coreLook';
import { LabelRoom } from './labelRoom';
import { PresentLabels } from './presentLabels';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountEclipseScene(
  shell: SceneShell,
  store: EclipseStore,
): Promise<() => void> {
  const eclipse = new EclipseController(shell);
  const restoreLight = leaveLightToTheWorlds(shell.lighting, shell.scene, shell.viewport.renderer);
  const labelVisibility = createLabelVisibility(shell, PART_IDS);
  const presentLabels = new PresentLabels(labelVisibility);
  const labelRoom = new LabelRoom(shell.labels, shell.viewport);
  const removeFrame = shell.onFrame((deltaSeconds) => {
    const moving = eclipse.update(deltaSeconds);
    presentLabels.refresh(eclipse.shown);
    labelRoom.update(shell.rig.camera, eclipse.shown?.state);
    return moving;
  });
  const release = () => {
    removeFrame();
    labelRoom.dispose();
    labelVisibility.dispose();
    restoreLight();
    eclipse.dispose();
  };
  try {
    const unbind = await bindStore(store, { ...shell, eclipse, labelVisibility: presentLabels });
    presentLabels.refresh(eclipse.shown);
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
