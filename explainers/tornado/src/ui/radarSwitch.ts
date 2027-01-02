import type { Disposer } from '@core/ui/disposers';
import { queryAll } from '@core/ui/dom';
import { watch } from '@core/ui/subscribe';
import type { CameraView } from '../ids';
import { viewOf } from '../model/views';
import type { TornadoStore } from '../state';

const SWITCH = '[data-view="radar"]';
const NOTHING_TO_SHOW: ReadonlySet<CameraView> = new Set(['inside', 'radar']);

export function mountRadarSwitch(root: ParentNode, store: TornadoStore): Disposer {
  const switches = queryAll<HTMLButtonElement>(root, SWITCH);
  return watch(
    store,
    (state) => NOTHING_TO_SHOW.has(viewOf(state, state.phase)),
    (isIdle) =>
      switches.forEach((button) => {
        button.disabled = isIdle;
      }),
  );
}
