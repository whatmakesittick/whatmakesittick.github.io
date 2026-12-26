import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneOptions, SceneShell } from '@core/scene/shell';
import { LABEL_PRIORITY } from '../model/layout';
import type { StarlinkStore } from '../state';
import { AIR } from '../theme';
import { bindStore } from './bindings';
import { StarlinkController } from './controller';
import { PresentLabels } from './presentLabels';

export const SCENE_OPTIONS: SceneOptions = {
  background: AIR.room,
  stage: false,
  gaugeSide: 'top',
  camera: { fov: 34, near: 0.05, far: 3200, maxPolarAngle: Math.PI, floorMargin: 0 },
};

export async function mountStarlinkScene(
  shell: SceneShell,
  store: StarlinkStore,
): Promise<() => void> {
  const starlink = new StarlinkController(shell);
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const presentLabels = new PresentLabels(labelVisibility);
  const refreshLabels = () => presentLabels.refresh(store.getState(), starlink.small);
  refreshLabels();
  const removeFrame = shell.onFrame((deltaSeconds) => {
    refreshLabels();
    return starlink.update(deltaSeconds);
  });
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    starlink.dispose();
  };
  try {
    const unbind = await bindStore(store, { ...shell, starlink, labelVisibility: presentLabels });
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
