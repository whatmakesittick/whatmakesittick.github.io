import type { SceneOptions, SceneShell } from '@core/scene/shell';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { PartId } from '../ids';
import type { HoverboardStore } from '../state';
import { THEME } from '../theme';
import { bindStore } from './bindings';
import { HoverboardController } from './controller';
import { LABEL_PRIORITY } from './partInfo';

const CAMERA = {
  fov: 32,
  near: 0.05,
  far: 2000,
  maxPolarAngle: Math.PI * 0.62,
  minDistance: 2,
  maxDistance: 400,
  floorMargin: 0.5,
} as const;

const HAZE = { near: 250, far: 1600 } as const;
const HIGHLIGHT_DIM = { saturation: 0.4, brightness: 0.55, emissive: 0.25 } as const;
const UNDIMMED_PARTS: readonly PartId[] = ['gorge', 'takeOffPad', 'landingPlatform', 'wake'];

export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.skyHorizon,
  fog: { color: THEME.haze, near: HAZE.near, far: HAZE.far },
  stage: false,
  camera: {
    fov: CAMERA.fov,
    near: CAMERA.near,
    far: CAMERA.far,
    maxPolarAngle: CAMERA.maxPolarAngle,
    distance: { min: CAMERA.minDistance, max: CAMERA.maxDistance },
    floorMargin: CAMERA.floorMargin,
  },
  gaugeSide: 'right',
  highlight: { dim: HIGHLIGHT_DIM, undimmed: [UNDIMMED_GROUP, ...UNDIMMED_PARTS] },
};

export async function mountHoverboardScene(
  shell: SceneShell,
  store: HoverboardStore,
): Promise<() => void> {
  const board = new HoverboardController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => board.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    board.release();
  };
  try {
    const unbind = await bindStore(store, { board, labelVisibility, ...shell });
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
