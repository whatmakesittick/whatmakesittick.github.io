import type { ExplainerStore, Playback } from '../explainer';
import { disposeAll } from './disposers';
import type { Disposer } from './disposers';
import { requireElement } from './dom';
import { steadyText } from './steadyText';
import { watchLocalized } from './subscribe';

export type ReadoutText<S> = (state: S) => string;

export function mountLiveReadouts<S extends Playback>(
  root: ParentNode,
  store: ExplainerStore<S>,
  readouts: Readonly<Record<string, ReadoutText<NoInfer<S>>>>,
): Disposer {
  return disposeAll(
    Object.entries(readouts).map(([id, text]) => {
      const show = steadyText(requireElement(root, `[data-readout="${id}"]`), (preset) =>
        store.rehearse(preset).map(text),
      );
      return watchLocalized(store, text, show);
    }),
  );
}
