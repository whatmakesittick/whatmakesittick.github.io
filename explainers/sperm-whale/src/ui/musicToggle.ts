import type { Disposer } from '@core/ui/disposers';
import { watch } from '@core/ui/subscribe';
import type { WhaleStore } from '../state';

export function mountMusicToggle(root: Document, store: WhaleStore): Disposer {
  const button = root.querySelector<HTMLButtonElement>('[data-view="music"]');
  if (!button) return () => undefined;
  return watch(
    store,
    (state) => state.view.sound,
    (soundOn) => {
      button.disabled = !soundOn;
    },
  );
}
