import type { Disposer } from '@core/ui/disposers';
import type { WhaleStore } from '../state';
import { mountProfile } from './profile';

export function mountWhaleGauge(gauge: HTMLElement, store: WhaleStore): Disposer {
  return mountProfile(gauge, store);
}
