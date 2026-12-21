import { t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { watch } from '@core/ui/subscribe';
import { liveReading } from '../state';
import type { HumanoidRobotStore } from '../state';
import { mountFootMap } from './footMap';
import { isWaking } from './reading';

const KNEE_LABELS = [
  ['readouts.knee', 'readouts.newKnee'],
  ['readouts.kneePush', 'readouts.newKneeTurns'],
] as const;

export function mountRobotGauge(gauge: HTMLElement, store: HumanoidRobotStore): Disposer {
  const labels = gauge.querySelectorAll('[data-readout^="knee"] dt');
  return disposeAll([
    mountFootMap(gauge, store),
    watch(
      store,
      (state) => Number(isWaking(liveReading(state))),
      (waking) =>
        labels.forEach((label, row) => {
          const key = KNEE_LABELS[row][waking];
          label.setAttribute('data-i18n', key);
          label.textContent = t(key);
        }),
    ),
  ]);
}
