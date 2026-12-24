import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import { LABEL_PRIORITY } from '../ids';
import type { CameraView } from '../ids';
import type { FireworkStore } from '../state';
import { bindStore } from './bindings';
import { FireworkController } from './controller';
import { LabelRoom } from './labelRoom';
import { PresentLabels } from './presentLabels';

export { SCENE_OPTIONS } from './sceneOptions';

const fireworkLight = (_lighting: SceneShell['lighting'], _scene: SceneShell['scene']) => ({
  show: (_view: CameraView): void => {},
  restore: (): void => {},
});

function onNewView(run: (view: CameraView) => void): (view: CameraView) => void {
  let last: CameraView | null = null;
  return (view) => {
    if (view === last) return;
    last = view;
    run(view);
  };
}

export async function mountFireworkScene(
  shell: SceneShell,
  store: FireworkStore,
): Promise<() => void> {
  const light = fireworkLight(shell.lighting, shell.scene);
  const firework = new FireworkController(shell);
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const presentLabels = new PresentLabels(labelVisibility);
  const labelRoom = new LabelRoom(shell);
  const lightView = onNewView((view) => light.show(view));
  const removeFrame = shell.onFrame((deltaSeconds) => {
    const moving = firework.update(deltaSeconds);
    const { shown } = firework;
    if (shown) lightView(shown.view);
    presentLabels.refresh(shown);
    labelRoom.keepClear(shown);
    return moving;
  });
  const release = () => {
    removeFrame();
    labelRoom.dispose();
    labelVisibility.dispose();
    firework.dispose();
    light.restore();
  };
  try {
    const unbind = await bindStore(store, {
      ...shell,
      firework,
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
