import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneOptions, SceneShell } from '@core/scene/shell';
import type { TunnelStore } from '../state';
import { bindStore } from './bindings';
import { TunnelController } from './controller';
import { tunnelBoringMachineLight } from './lighting';
import { LABEL_PRIORITY } from './partInfo';
import { SCENE_OPTIONS as MODEL_SCENE_OPTIONS } from './sceneOptions';
import { keepsShaftClipHit } from './shaftClip';

export const SCENE_OPTIONS: SceneOptions = {
  ...MODEL_SCENE_OPTIONS,
  occlusionHitFilter: keepsShaftClipHit,
};

export async function mountTunnelScene(shell: SceneShell, store: TunnelStore): Promise<() => void> {
  const restoreLight = tunnelBoringMachineLight(shell.lighting);
  const tunnel = new TunnelController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => tunnel.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    tunnel.dispose();
    restoreLight();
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
