import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import type { AirTaxiStore } from '../state';
import { bindStore } from './bindings';
import { AirTaxiController } from './controller';
import { airTaxiLight } from './lighting';
import { LABEL_PRIORITY } from './partInfo';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountAirTaxiScene(
  shell: SceneShell,
  store: AirTaxiStore,
): Promise<() => void> {
  const restoreLight = airTaxiLight(shell.lighting);
  const airTaxi = new AirTaxiController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => airTaxi.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    airTaxi.dispose();
    restoreLight();
  };
  try {
    const unbind = await bindStore(store, { airTaxi, labelVisibility, ...shell });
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
