import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, createAssemblyState } from '../state';
import type { AuroraStore, AuroraStoreState, Preset } from '../state';
import type { AuroraController } from './controller';

export interface SceneTargets extends PresetTargets {
  aurora: Pick<AuroraController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(store: AuroraStore, targets: SceneTargets): Promise<() => void> {
  const { aurora, labelVisibility } = targets;
  const push = (state: AuroraStoreState) => aurora.setState(createAssemblyState(state));
  await aurora.build(createAssemblyState(store.getState()));
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<AuroraStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: aurora.views,
      labels: labelVisibility,
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
