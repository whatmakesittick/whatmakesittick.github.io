import { yieldToMain } from '@core/scene/pacing';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { SceneOptions, SceneShell } from '@core/scene/shell';
import type { CoffeeStore } from '../state';
import { bindStore, createMachineLabels } from './bindings';
import { CoffeeController } from './controller';
import { LABEL_PRIORITY } from './partInfo';
import { THEME } from '../theme';

export { bindStore, machineLabelPolicy } from './bindings';
export type { SceneTargets } from './bindings';
export { CoffeeController } from './controller';

const FOG_NEAR_M = 3;
const FOG_FAR_M = 8;

export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.wall,
  fog: { color: THEME.wall, near: FOG_NEAR_M, far: FOG_FAR_M },
  stage: false,
  camera: {
    near: 0.005,
    far: 12,
    floorMargin: 0.01,
    maxPolarAngle: Math.PI * 0.52,
    distance: { min: 0.08, max: 2.6 },
  },
  highlight: {
    dim: { saturation: 0.3, brightness: 0.5, emissive: 0.25 },
    undimmed: [UNDIMMED_GROUP],
  },
};

export async function mountCoffeeScene(shell: SceneShell, store: CoffeeStore): Promise<() => void> {
  const coffee = new CoffeeController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => coffee.update(deltaSeconds));
  const labelVisibility = createMachineLabels(shell, store, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    coffee.dispose();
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
