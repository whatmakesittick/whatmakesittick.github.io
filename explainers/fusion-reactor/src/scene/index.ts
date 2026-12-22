import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import type { FusionStore } from '../state';
import { bindStore } from './bindings';
import { FusionController } from './controller';
import { fusionReactorLight } from './lighting';
import { LABEL_PRIORITY } from './partInfo';
import { PresentLabels } from './presentLabels';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountFusionScene(shell: SceneShell, store: FusionStore): Promise<() => void> {
  const reactor = new FusionController(shell);
  const light = fusionReactorLight(shell.lighting, shell.scene);
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const presentLabels = new PresentLabels(labelVisibility);
  const removeFrame = shell.onFrame((deltaSeconds) => {
    const moving = reactor.update(deltaSeconds);
    presentLabels.refresh(reactor.shown, reactor.opening);
    if (reactor.shown) light.follow(shell.rig.camera.position, reactor.shown, reactor.dim);
    return moving;
  });
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    reactor.dispose();
    light.restore();
  };
  try {
    const unbind = await bindStore(store, {
      ...shell,
      reactor,
      labelVisibility: presentLabels,
    });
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
