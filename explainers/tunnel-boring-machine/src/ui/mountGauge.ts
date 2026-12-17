import type { Disposer } from '@core/ui/disposers';
import type { TunnelStore } from '../state';
import { mountSupportWindow } from './supportWindow';

export function mountTunnelGauge(gauge: HTMLElement, store: TunnelStore): Disposer {
  return mountSupportWindow(gauge, store);
}
