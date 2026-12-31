import { yieldToMain } from '@core/scene/pacing';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneOptions, SceneShell } from '@core/scene/shell';
import { LABEL_PRIORITY } from '../ids';
import { CAMERA } from '../model';
import type { VolcanoStore } from '../state';
import { ROOM } from '../theme';
import { bindStore } from './bindings';
import { VolcanoController } from './controller';
import { PresentLabels } from './presentLabels';

export const SCENE_OPTIONS: SceneOptions = {
  background: ROOM.dark,
  stage: false,
  gaugeSide: 'right',
  camera: {
    fov: CAMERA.fov,
    near: CAMERA.near,
    far: CAMERA.far,
    maxPolarAngle: Math.PI,
    floorMargin: 0,
  },
  highlight: { undimmed: [UNDIMMED_GROUP] },
};

export async function mountVolcanoScene(
  shell: SceneShell,
  store: VolcanoStore,
): Promise<() => void> {
  const volcano = new VolcanoController(shell);
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const presentLabels = new PresentLabels(labelVisibility);
  const removeFrame = shell.onFrame((deltaSeconds) => {
    const moving = volcano.update(deltaSeconds);
    presentLabels.refresh(volcano.shown);
    return moving;
  });
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    volcano.dispose();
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
