import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { chapterElement } from '@core/ui/sections';
import { acidMadeM, clockReading, iodideMadeM } from '../state';
import type { ClockStore } from '../state';
import { formatMillimolar } from './format';
import { mountStepList } from './stepList';

export function mountSlowStep(root: Document, store: ClockStore): Disposer {
  const chapter = chapterElement(root, 'slowStep');
  return disposeAll([
    mountStepList(chapter, store),
    mountLiveReadouts(chapter, store, {
      bisulfiteLeft: (state) => formatMillimolar(clockReading(state).bisulfiteM),
      iodideMade: (state) => formatMillimolar(iodideMadeM(clockReading(state))),
      acidMade: (state) => formatMillimolar(acidMadeM(clockReading(state))),
    }),
  ]);
}
