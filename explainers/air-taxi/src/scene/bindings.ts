import { DoubleBuffer } from '@core/scene/doubleBuffer';
import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, createAssemblyState, writeAssemblyState } from '../state';
import type { AirTaxiStore, AirTaxiStoreState, AssemblySource, Preset } from '../state';
import type { AirTaxiController } from './controller';

export interface SceneTargets extends PresetTargets {
  airTaxi: Pick<AirTaxiController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(store: AirTaxiStore, targets: SceneTargets): Promise<() => void> {
  const { airTaxi, labelVisibility } = targets;
  const assemblyState = new DoubleBuffer(
    () => createAssemblyState(store.getState()),
    writeAssemblyState,
  );
  const push = (state: AssemblySource) => airTaxi.setState(assemblyState.handOver(state));
  await airTaxi.build(assemblyState.current);
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<AirTaxiStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: airTaxi.views,
      labels: labelVisibility,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
