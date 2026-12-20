import type { Disposer } from '@core/ui/disposers';
import type { HumanoidRobotStore } from '../state';
import { mountFootMap } from './footMap';

export function mountRobotGauge(gauge: HTMLElement, store: HumanoidRobotStore): Disposer {
  return mountFootMap(gauge, store);
}
