import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, createAssemblyState } from '../state';
import type { ArtemisStore, ArtemisStoreState, Preset } from '../state';
import type { ArtemisController } from './controller';

export interface SceneTargets extends PresetTargets {
  artemis: Pick<ArtemisController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(store: ArtemisStore, targets: SceneTargets): Promise<() => void> {
  const { artemis, labelVisibility } = targets;
  const push = (state: ArtemisStoreState) =>
    artemis.setState(createAssemblyState(state), state.playing);
  await artemis.build(createAssemblyState(store.getState()));
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<ArtemisStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: artemis.views,
      labels: labelVisibility,
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
