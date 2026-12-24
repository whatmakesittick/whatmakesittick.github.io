import { DoubleBuffer } from '@core/scene/doubleBuffer';
import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, createAssemblyState, viewOf, writeAssemblyState } from '../state';
import type { FireworkStore, FireworkStoreState, Preset } from '../state';
import type { FireworkController } from './controller';

export interface SceneTargets extends PresetTargets {
  firework: Pick<FireworkController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(store: FireworkStore, targets: SceneTargets): Promise<() => void> {
  const { firework, labelVisibility } = targets;
  const assemblyState = new DoubleBuffer(
    () => createAssemblyState(store.getState()),
    writeAssemblyState,
  );
  const push = (state: FireworkStoreState) =>
    firework.setState(assemblyState.handOver(state), viewOf(state));
  await firework.build(assemblyState.current);
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<FireworkStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: firework.views,
      labels: labelVisibility,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
