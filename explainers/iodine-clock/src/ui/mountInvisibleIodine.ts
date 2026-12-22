import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { chapterElement } from '@core/ui/sections';
import { clockReading } from '../state';
import type { ClockStore } from '../state';
import { formatLifetime } from './format';
import { mountStepList } from './stepList';

export function mountInvisibleIodine(root: Document, store: ClockStore): Disposer {
  const chapter = chapterElement(root, 'invisibleIodine');
  return disposeAll([
    mountStepList(chapter, store),
    mountLiveReadouts(chapter, store, {
      iodineLifetime: (state) => formatLifetime(clockReading(state).lifetimeSeconds),
    }),
  ]);
}
