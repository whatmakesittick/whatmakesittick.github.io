import type { Disposer } from '@core/ui/disposers';
import type { StarshipCatchStore } from '../state';
import { mountEngineMap } from './engineMap';

export function mountStarshipCatchGauge(gauge: HTMLElement, store: StarshipCatchStore): Disposer {
  return mountEngineMap(gauge, store);
}
