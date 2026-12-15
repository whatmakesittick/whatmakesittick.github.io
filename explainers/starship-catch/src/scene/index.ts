import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneOptions, SceneShell } from '@core/scene/shell';
import { MAX_POLAR_ANGLE } from '../model';
import type { StarshipCatchStore } from '../state';
import { THEME } from '../theme';
import { bindStore } from './bindings';
import { StarshipCatchController } from './controller';
import { LABEL_PRIORITY } from './partInfo';

export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.skyHorizon,
  fog: { color: THEME.skyHorizon, near: 1500, far: 70000 },
  stage: false,
  camera: {
    fov: 32,
    near: 1,
    far: 120000,
    floorMargin: 2,
    maxPolarAngle: MAX_POLAR_ANGLE,
    distance: { min: 12, max: 6000 },
  },
  gaugeSide: 'right',
  highlight: { undimmed: ['site', 'launchMount', 'plume'] },
};

export async function mountStarshipCatchScene(
  shell: SceneShell,
  store: StarshipCatchStore,
): Promise<() => void> {
  const starship = new StarshipCatchController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => starship.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    starship.dispose();
  };
  try {
    const unbind = await bindStore(store, { starship, labelVisibility, ...shell });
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
