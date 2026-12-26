import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { setText } from '@core/ui/dom';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { watchLocalized } from '@core/ui/subscribe';
import { valveFacts, valveMoment } from '../model';
import { timeOf } from '../state';
import type { HeartStore } from '../state';
import { formatBetween, formatCount, formatMs, formatValveMoment } from './format';
import { readoutElement } from './readoutElement';

export function mountValveReadouts(root: Document, store: HeartStore): Disposer {
  const between = readoutElement(root, 'valve-between');
  const leaflets = readoutElement(root, 'valve-leaflets');
  const opens = readoutElement(root, 'valve-opens');
  const closes = readoutElement(root, 'valve-closes');
  return disposeAll([
    watchLocalized(
      store,
      (state) => state.valve,
      (valve) => {
        const facts = valveFacts(valve);
        setText(between, formatBetween(valve));
        setText(leaflets, formatCount(facts.leaflets));
        setText(opens, formatMs(facts.opensAtMs));
        setText(closes, formatMs(facts.closesAtMs));
      },
    ),
    mountLiveReadouts(root, store, {
      'valve-now': (state) => formatValveMoment(valveMoment(state.valve, timeOf(state))),
    }),
  ]);
}
