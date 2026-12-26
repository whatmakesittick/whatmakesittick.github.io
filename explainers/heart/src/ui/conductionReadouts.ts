import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { requireElement } from '@core/ui/dom';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { watchLocalized } from '@core/ui/subscribe';
import { conductionSite, ecgMillivolts } from '../model';
import { timeOf } from '../state';
import type { HeartStore } from '../state';
import { EcgView } from './ecgView';
import { formatMillivolts, formatMs, formatSignal, roundMillivolts } from './format';

export function mountConductionReadouts(root: Document, store: HeartStore): Disposer {
  const view = new EcgView(requireElement<HTMLCanvasElement>(root, '[data-view="ecg"]'));
  const unmount = disposeAll([
    mountLiveReadouts(root, store, {
      'conduction-where': (state) => formatSignal(conductionSite(timeOf(state))),
      'conduction-since': (state) => formatMs(Math.floor(timeOf(state))),
      'conduction-trace': (state) =>
        formatMillivolts(roundMillivolts(ecgMillivolts(timeOf(state)))),
    }),
    watchLocalized(store, timeOf, (time) => view.draw(time)),
  ]);
  return () => {
    unmount();
    view.dispose();
  };
}
