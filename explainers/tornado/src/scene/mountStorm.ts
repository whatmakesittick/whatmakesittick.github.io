import { leaveLightToTheWorlds } from '@core/scene/coreLook';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import { LABEL_PRIORITY } from '../ids';
import type { TornadoStore } from '../state';
import { bindStore } from './bindings';
import { TornadoController } from './controller';
import { TornadoFilm } from './film';
import { LabelRoom } from './labelRoom';
import { PresentLabels } from './presentLabels';
import { RideCaption } from './rideCaption';

export async function mountStorm(shell: SceneShell, store: TornadoStore): Promise<() => void> {
  const { lighting, scene, viewport } = shell;
  const restoreLight = leaveLightToTheWorlds(lighting, scene, viewport.renderer);
  const film = new TornadoFilm(viewport);
  const tornado = new TornadoController(shell, film);
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const presentLabels = new PresentLabels(labelVisibility);
  const labelRoom = new LabelRoom(shell);
  const caption = new RideCaption(viewport.element);
  const removeFrame = shell.onFrame((deltaSeconds) => {
    const moving = tornado.update(deltaSeconds);
    presentLabels.refresh(tornado.shown);
    labelRoom.keepClear(tornado.subject);
    caption.show(tornado.riding);
    return moving;
  });
  const release = () => {
    removeFrame();
    labelRoom.dispose();
    caption.dispose();
    labelVisibility.dispose();
    tornado.dispose();
    film.dispose();
    restoreLight();
  };
  try {
    const unbind = await bindStore(store, { ...shell, tornado, labelVisibility: presentLabels });
    await film.prepare();
    return () => {
      unbind();
      release();
    };
  } catch (error) {
    release();
    throw error;
  }
}
