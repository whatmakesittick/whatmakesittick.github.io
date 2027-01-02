import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import { LABEL_PRIORITY } from '../ids';
import type { CameraView } from '../ids';
import type { FireworkStore } from '../state';
import { prefersReducedMotion } from '@core/reducedMotion';
import { bindStore } from './bindings';
import { CloseUp } from './closeUp';
import { CloseUpCard } from './closeUpCard';
import { CloseUpPicture } from './closeUpPicture';
import { FireworkController } from './controller';
import { LabelRoom } from './labelRoom';
import { fireworkLight } from './lighting';
import { PresentLabels } from './presentLabels';

export { SCENE_OPTIONS } from './sceneOptions';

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
  const card = new CloseUpCard(shell.viewport.element);
  const picture = new CloseUpPicture(shell, light, card.canvas);
  const closeUp = new CloseUp(card, picture, prefersReducedMotion());
  const firework = new FireworkController({ ...shell, card });
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const presentLabels = new PresentLabels(labelVisibility);
  const labelRoom = new LabelRoom(shell, card);
  const lightView = onNewView((view) => light.show(view));
  const removeFrame = shell.onFrame((deltaSeconds) => {
    const moving = firework.update(deltaSeconds);
    const { shown } = firework;
    if (shown) lightView(shown.view);
    const changing = closeUp.update(shown, firework.closeUp, deltaSeconds);
    presentLabels.refresh(shown);
    labelRoom.keepClear(shown);
    return moving || changing;
  });
  const release = () => {
    removeFrame();
    labelRoom.dispose();
    labelVisibility.dispose();
    firework.dispose();
    card.dispose();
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
