import { DoubleBuffer } from '@core/scene/doubleBuffer';
import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, createAssemblyState, writeAssemblyState } from '../state';
import type { AssemblySource, ChainsawStore, ChainsawStoreState, Preset } from '../state';
import type { ChainsawController } from './controller';

export interface SceneTargets extends PresetTargets {
  chainsaw: Pick<ChainsawController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export function bindStore(store: ChainsawStore, targets: SceneTargets): () => void {
  const { chainsaw, labelVisibility } = targets;
  const assemblyState = new DoubleBuffer(
    () => createAssemblyState(store.getState()),
    writeAssemblyState,
  );
  const push = (state: AssemblySource) => chainsaw.setState(assemblyState.handOver(state));
  chainsaw.build(assemblyState.handOver(store.getState()));
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<ChainsawStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: chainsaw.views,
      labels: labelVisibility,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
