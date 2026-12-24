import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import type { StationStore } from '../state';
import { bindStore } from './bindings';
import { StationController } from './controller';
import { onlySunlight } from './lighting';
import { LABEL_PRIORITY } from './partInfo';
import { PresentLabels } from './presentLabels';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountStationScene(
  shell: SceneShell,
  store: StationStore,
): Promise<() => void> {
  const restoreLight = onlySunlight(shell.lighting, shell.scene, shell.viewport.renderer);
  const station = new StationController(shell);
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const presentLabels = new PresentLabels(labelVisibility);
  const removeFrame = shell.onFrame((deltaSeconds) => {
    const moving = station.update(deltaSeconds);
    presentLabels.refresh(station.labelledParts());
    return moving;
  });
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    station.dispose();
    restoreLight();
  };
  try {
    const unbind = await bindStore(store, { ...shell, station, labelVisibility: presentLabels });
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
