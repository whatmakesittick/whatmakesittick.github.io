import type { Disposer } from '@core/ui/disposers';
import type { AirTaxiStore } from '../state';
import { mountPropellerMap } from './propellerMap';

export function mountAirTaxiGauge(gauge: HTMLElement, store: AirTaxiStore): Disposer {
  return mountPropellerMap(gauge, store);
}
