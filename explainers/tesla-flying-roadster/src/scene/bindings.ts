import { DoubleBuffer } from '@core/scene/doubleBuffer';
import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, createAssemblyState, createLiveReader, writeAssemblyState } from '../state';
import type { AssemblySource, Preset, ThrusterCarStore, ThrusterCarStoreState } from '../state';
import type { ThrusterCarController } from './controller';

export interface SceneTargets extends PresetTargets {
  car: Pick<ThrusterCarController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(
  store: ThrusterCarStore,
  targets: SceneTargets,
): Promise<() => void> {
  const { car, labelVisibility } = targets;
  const read = createLiveReader();
  const assemblyState = new DoubleBuffer(
    () => createAssemblyState(store.getState(), read),
    (free, source: AssemblySource) => writeAssemblyState(free, source, read),
  );
  const push = (state: AssemblySource) => car.setState(assemblyState.handOver(state));
  await car.build(assemblyState.handOver(store.getState()));
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<ThrusterCarStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: car.views,
      labels: labelVisibility,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
