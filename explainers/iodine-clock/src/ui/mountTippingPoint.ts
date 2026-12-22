import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { chapterElement } from '@core/ui/sections';
import { clockReading, switchSecondsOf } from '../state';
import type { ClockStore } from '../state';
import { mountClockGraph } from './clockGraph';
import { formatMillimolar, formatPace, formatSwitch } from './format';
import { formatIodineNow } from './readouts';

export function mountTippingPoint(root: Document, store: ClockStore): Disposer {
  const chapter = chapterElement(root, 'tippingPoint');
  return disposeAll([
    mountClockGraph(chapter, store),
    mountLiveReadouts(chapter, store, {
      switchAt: (state) => formatSwitch(switchSecondsOf(state)),
      bisulfiteNow: (state) => formatMillimolar(clockReading(state).bisulfiteM),
      iodineNow: formatIodineNow,
      pace: (state) => formatPace(state.phase, switchSecondsOf(state), state.speed),
    }),
  ]);
}
