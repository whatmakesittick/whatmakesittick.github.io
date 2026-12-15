import type { Disposer } from '@core/ui/disposers';
import type { HoverboardStore } from '../state';
import { mountMotorMap } from './motorMap';

export function mountHoverboardGauge(gauge: HTMLElement, store: HoverboardStore): Disposer {
  return mountMotorMap(gauge, store);
}
