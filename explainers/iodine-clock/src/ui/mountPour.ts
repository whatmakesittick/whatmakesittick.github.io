import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { chapterElement } from '@core/ui/sections';
import { clockReading } from '../state';
import type { ClockStore } from '../state';
import { formatClock } from './format';

export function mountPour(root: Document, store: ClockStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'pour'), store, {
    pourClock: (state) => {
      const { seconds, switchSeconds } = clockReading(state);
      return formatClock(seconds, switchSeconds);
    },
  });
}
