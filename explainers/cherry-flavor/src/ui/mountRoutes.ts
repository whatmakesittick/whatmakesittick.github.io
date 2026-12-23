import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { chapterElement } from '@core/ui/sections';
import { noseShare } from '../model';
import { flavorReading } from '../state';
import type { FlavorStore } from '../state';
import { formatPercent } from './format';
import { perceptText } from './text';

export function mountRoutes(root: Document, store: FlavorStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'routes'), store, {
    routesOrtho: (state) => formatPercent(noseShare(flavorReading(state).ortho)),
    routesRetro: (state) => formatPercent(noseShare(flavorReading(state).retro)),
    routesNotice: (state) => perceptText(flavorReading(state)),
  });
}
