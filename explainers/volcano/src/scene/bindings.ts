import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, createAssemblyState } from '../state';
import type { Preset, VolcanoStore, VolcanoStoreState } from '../state';
import type { VolcanoController } from './controller';

export interface SceneTargets extends PresetTargets {
  volcano: Pick<VolcanoController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(store: VolcanoStore, targets: SceneTargets): Promise<() => void> {
  const { volcano, labelVisibility } = targets;
  const push = (state: VolcanoStoreState) =>
    volcano.setState(createAssemblyState(state), state.playing);
  await volcano.build(createAssemblyState(store.getState()));
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<VolcanoStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: volcano.views,
      labels: labelVisibility,
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
