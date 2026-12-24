import { DoubleBuffer } from '@core/scene/doubleBuffer';
import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, createAssemblyState, writeAssemblyState } from '../state';
import type { AssemblySource, Preset, StationStore, StationStoreState } from '../state';
import type { StationController } from './controller';

export interface SceneTargets extends PresetTargets {
  station: Pick<StationController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(store: StationStore, targets: SceneTargets): Promise<() => void> {
  const { station, labelVisibility } = targets;
  const assemblyState = new DoubleBuffer(
    () => createAssemblyState(store.getState()),
    writeAssemblyState,
  );
  const push = (state: AssemblySource) => station.setState(assemblyState.handOver(state));
  await station.build(assemblyState.current);
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<StationStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: station.views,
      labels: labelVisibility,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
