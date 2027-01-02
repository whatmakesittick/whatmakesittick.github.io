import type { SceneShell } from '@core/scene/shell';
import type { TornadoStore } from '../state';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountTornadoScene(
  shell: SceneShell,
  store: TornadoStore,
): Promise<() => void> {
  const { mountStorm } = await import('./mountStorm');
  return mountStorm(shell, store);
}
