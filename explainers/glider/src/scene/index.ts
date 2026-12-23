import { applyLight } from '@core/scene/lighting';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import type { GliderStore } from '../state';
import { bindStore } from './bindings';
import { KEY_LIGHT } from './constants';
import { GliderController } from './gliderController';
import { LABEL_PRIORITY } from './partInfo';

export { SCENE_OPTIONS } from './sceneOptions';

export function mountGliderScene(shell: SceneShell, store: GliderStore): () => void {
  const restoreKeyLight = applyLight(shell.lighting.key, KEY_LIGHT);
  const glider = new GliderController(shell);
  const removeFrame = shell.onFrame(() => glider.update(store.getState()));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const unbind = bindStore(store, { glider, labelVisibility, ...shell });
  return () => {
    removeFrame();
    labelVisibility.dispose();
    unbind();
    glider.dispose();
    restoreKeyLight();
  };
}
