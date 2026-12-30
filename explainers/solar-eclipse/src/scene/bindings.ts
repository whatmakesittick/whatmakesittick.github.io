import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, createAssemblyState } from '../state';
import type { EclipseStore, EclipseStoreState, Preset } from '../state';
import type { EclipseController } from './controller';

export interface SceneTargets extends PresetTargets {
  eclipse: Pick<EclipseController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(store: EclipseStore, targets: SceneTargets): Promise<() => void> {
  const { eclipse, labelVisibility } = targets;
  const push = (state: EclipseStoreState) =>
    eclipse.setState(createAssemblyState(state), state.playing);
  await eclipse.build(createAssemblyState(store.getState()));
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<EclipseStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: eclipse.views,
      labels: labelVisibility,
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
