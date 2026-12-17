import { UNDIMMED_GROUP } from '@core/scene/materials';
import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneOptions, SceneShell } from '@core/scene/shell';
import type { PartId } from '../ids';
import type { TunnelStore } from '../state';
import { THEME } from '../theme';
import { bindStore } from './bindings';
import { TunnelController } from './controller';
import { LABEL_PRIORITY } from './partInfo';
import { keepsShaftClipHit } from './shaftClip';

const CAMERA = {
  fov: 40,
  near: 0.25,
  far: 4000,
  minDistance: 2.5,
  maxDistance: 700,
  floorMargin: 0.3,
  maxPolarAngle: Math.PI * 0.75,
} as const;

const UNDIMMED_PARTS: readonly PartId[] = ['river', 'ground', 'ring', 'shaft'];

export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.background,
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
  highlight: { undimmed: [UNDIMMED_GROUP, ...UNDIMMED_PARTS] },
  occlusionHitFilter: keepsShaftClipHit,
};

export async function mountTunnelScene(shell: SceneShell, store: TunnelStore): Promise<() => void> {
  const tunnel = new TunnelController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => tunnel.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    tunnel.dispose();
  };
  try {
    const unbind = await bindStore(store, { tunnel, labelVisibility, ...shell });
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
