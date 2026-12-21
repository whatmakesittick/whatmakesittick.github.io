import { t } from '@core/i18n';
import { setText } from '@core/ui/dom';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { watch } from '@core/ui/subscribe';
import { liveReading } from '../state';
import type { HumanoidRobotStore } from '../state';
import { mountFootMap } from './footMap';
import { isWaking } from './reading';
import { KNEE_LABELS } from './readouts';

const LABEL_ATTRIBUTE = 'data-i18n';

export function showKneeLabels(gauge: ParentNode, waking: boolean): void {
  Object.entries(KNEE_LABELS).forEach(([id, keys]) => {
    const label = gauge.querySelector(`[data-readout="${id}"] dt`);
    const key = keys[Number(waking)];
    if (!label || label.getAttribute(LABEL_ATTRIBUTE) === key) return;
    label.setAttribute(LABEL_ATTRIBUTE, key);
    setText(label, t(key));
  });
}

export function mountRobotGauge(gauge: HTMLElement, store: HumanoidRobotStore): Disposer {
  return disposeAll([
    mountFootMap(gauge, store),
    watch(
      store,
      (state) => isWaking(liveReading(state)),
      (waking) => showKneeLabels(gauge, waking),
    ),
  ]);
}
