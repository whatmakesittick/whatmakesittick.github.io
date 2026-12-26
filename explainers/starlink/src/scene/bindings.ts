import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, createAssemblyState } from '../state';
import type { Preset, StarlinkStore, StarlinkStoreState } from '../state';
import type { StarlinkController } from './controller';

export interface SceneTargets extends PresetTargets {
  starlink: Pick<StarlinkController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(store: StarlinkStore, targets: SceneTargets): Promise<() => void> {
  const { starlink, labelVisibility } = targets;
  const push = (state: StarlinkStoreState) => starlink.setState(createAssemblyState(state));
  await starlink.build(createAssemblyState(store.getState()));
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<StarlinkStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: starlink.views,
      labels: labelVisibility,
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
