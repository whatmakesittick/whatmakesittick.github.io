import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS } from '../state';
import type { Preset, TornadoStore, TornadoStoreState } from '../state';
import type { TornadoController } from './controller';

export interface SceneTargets extends PresetTargets {
  tornado: Pick<TornadoController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(store: TornadoStore, targets: SceneTargets): Promise<() => void> {
  const { tornado, labelVisibility } = targets;
  await tornado.build(store.getState());
  tornado.setState(store.getState());
  const unsubscribers = [
    store.subscribe((state) => tornado.setState(state)),
    bindPresets<TornadoStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: tornado.views,
      labels: labelVisibility,
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
