import { yieldToMain } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import type { CoffeeStore } from '../state';
import { bindStore, createMachineLabels } from './bindings';
import { CoffeeController } from './controller';
import { coffeeMakersLight } from './lighting';
import { LABEL_PRIORITY } from './partInfo';

export { bindStore, machineLabelPolicy } from './bindings';
export type { SceneTargets } from './bindings';
export { CoffeeController } from './controller';
export { SCENE_OPTIONS } from './sceneOptions';

export async function mountCoffeeScene(shell: SceneShell, store: CoffeeStore): Promise<() => void> {
  const coffee = new CoffeeController(shell);
  const restoreLight = coffeeMakersLight(shell.lighting);
  const removeFrame = shell.onFrame((deltaSeconds) => coffee.update(deltaSeconds));
  const labelVisibility = createMachineLabels(shell, store, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    coffee.dispose();
    restoreLight();
  };
  try {
    const unbind = await bindStore(store, { coffee, labelVisibility, ...shell });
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
