import type { Disposer } from '@core/ui/disposers';
import type { CoffeeStore } from '../state';
import { mountPressureChart } from './pressureChart';

export function mountCoffeeGauge(gauge: HTMLElement, store: CoffeeStore): Disposer {
  return mountPressureChart(gauge, store);
}
