import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { chapterElement } from '@core/ui/sections';
import { thrustNow } from '../state';
import type { EngineStore } from '../state';
import { formatThrust } from './format';

export function mountReverse(root: Document, store: EngineStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'reverse'), store, {
    thrustLive: (state) => formatThrust(thrustNow(state)),
  });
}
