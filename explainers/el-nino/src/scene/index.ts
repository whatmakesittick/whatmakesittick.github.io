import { UNDIMMED_GROUP } from '@core/scene/materials';
import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneOptions, SceneShell } from '@core/scene/shell';
import { LABEL_PRIORITY } from '../ids';
import type { ElNinoStore } from '../state';
import { SEA } from '../theme';
import { bindStore } from './bindings';
import { ElNinoController } from './controller';
import { PresentLabels } from './presentLabels';

export const SCENE_OPTIONS: SceneOptions = {
  background: SEA.room,
  stage: false,
  gaugeSide: 'top',
  camera: { fov: 34, near: 0.1, far: 600, maxPolarAngle: Math.PI / 2 },
  highlight: { dim: { saturation: 0.35, brightness: 0.42 }, undimmed: [UNDIMMED_GROUP] },
};

export async function mountElNinoScene(shell: SceneShell, store: ElNinoStore): Promise<() => void> {
  const elNino = new ElNinoController(shell);
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const presentLabels = new PresentLabels(labelVisibility);
  const refreshLabels = () => {
    const { preset, view } = store.getState();
    presentLabels.refresh({ preset, trueShape: view.trueShape, small: elNino.small });
  };
  refreshLabels();
  const removeFrame = shell.onFrame((deltaSeconds) => {
    refreshLabels();
    return elNino.update(deltaSeconds);
  });
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    elNino.dispose();
  };
  try {
    const unbind = await bindStore(store, { ...shell, elNino, labelVisibility: presentLabels });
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
