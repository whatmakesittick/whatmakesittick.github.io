import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { requireElement } from '@core/ui/dom';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { watchLocalized } from '@core/ui/subscribe';
import { aorticFlow } from '../model';
import { pressuresOf, timeOf } from '../state';
import type { HeartStore } from '../state';
import { formatMlPerSecond, formatMmHg } from './format';
import { WiggersView } from './wiggersView';

export function mountCycleReadouts(root: Document, store: HeartStore): Disposer {
  const view = new WiggersView(requireElement<HTMLCanvasElement>(root, '[data-view="wiggers"]'));
  const unmount = disposeAll([
    mountLiveReadouts(root, store, {
      'cycle-ventricle': (state) => formatMmHg(Math.round(pressuresOf(state).leftVentricle)),
      'cycle-aorta': (state) => formatMmHg(Math.round(pressuresOf(state).aorta)),
      'cycle-atrium': (state) => formatMmHg(Math.round(pressuresOf(state).leftAtrium)),
      'cycle-flow': (state) => formatMlPerSecond(Math.round(aorticFlow(timeOf(state)))),
    }),
    watchLocalized(store, timeOf, (time) => view.draw(time)),
  ]);
  return () => {
    unmount();
    view.dispose();
  };
}
