import { leaveLightToTheWorlds } from '@core/scene/coreLook';
import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import type { AuroraStore } from '../state';
import { bindStore } from './bindings';
import { AuroraController } from './controller';
import { LabelRoom } from './labelRoom';
import { STILL_PARTS_FIRST } from './partInfo';
import { PresentLabels } from './presentLabels';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountAuroraScene(shell: SceneShell, store: AuroraStore): Promise<() => void> {
  const aurora = new AuroraController(shell);
  const restoreLight = leaveLightToTheWorlds(shell.lighting, shell.scene, shell.viewport.renderer);
  const labelVisibility = createLabelVisibility(shell, STILL_PARTS_FIRST);
  const presentLabels = new PresentLabels(labelVisibility);
  const labelRoom = new LabelRoom(shell.labels, shell.viewport);
  const removeFrame = shell.onFrame((deltaSeconds) => {
    const moving = aurora.update(deltaSeconds);
    presentLabels.refresh(aurora.shown);
    labelRoom.update(shell.rig.camera);
    return moving;
  });
  const release = () => {
    removeFrame();
    labelRoom.dispose();
    labelVisibility.dispose();
    restoreLight();
    aurora.dispose();
  };
  try {
    const unbind = await bindStore(store, { ...shell, aurora, labelVisibility: presentLabels });
    presentLabels.refresh(aurora.shown);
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
