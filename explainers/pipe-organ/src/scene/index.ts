import { UNDIMMED_GROUP } from '@core/scene/materials';
import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneOptions, SceneShell } from '@core/scene/shell';
import { mountSound } from '../audio/bindSound';
import type { PipeOrganStore } from '../state';
import { THEME } from '../theme';
import { bindStore } from './bindings';
import { PipeOrganController } from './controller';
import { LABEL_PRIORITY } from './partInfo';

export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.background,
  stage: false,
  camera: {
    near: 0.02,
    far: 40,
    floorMargin: 0.05,
    maxPolarAngle: Math.PI * 0.52,
    distance: { min: 0.3, max: 16 },
  },
  highlight: { undimmed: [UNDIMMED_GROUP] },
};

export async function mountPipeOrganScene(
  shell: SceneShell,
  store: PipeOrganStore,
): Promise<() => void> {
  const organ = new PipeOrganController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => organ.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    organ.dispose();
  };
  try {
    const unbind = await bindStore(store, { organ, labelVisibility, ...shell });
    const stopSound = mountSound(store);
    await yieldToMain();
    return () => {
      stopSound();
      unbind();
      release();
    };
  } catch (error) {
    release();
    throw error;
  }
}
