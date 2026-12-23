import { DoubleBuffer } from '@core/scene/doubleBuffer';
import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, assemblyStateOf } from '../state';
import type { Preset, WhaleStore, WhaleStoreState } from '../state';
import type { WhaleController } from './controller';

export interface SceneTargets extends PresetTargets {
  whale: Pick<WhaleController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(store: WhaleStore, targets: SceneTargets): Promise<() => void> {
  const { whale, labelVisibility } = targets;
  const assemblyState = new DoubleBuffer(
    () => assemblyStateOf(store.getState()),
    (free, state: WhaleStoreState) => Object.assign(free, assemblyStateOf(state)),
  );
  const push = (state: WhaleStoreState) => whale.setState(assemblyState.handOver(state));
  await whale.build(assemblyState.handOver(store.getState()));
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<WhaleStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: whale.views,
      labels: labelVisibility,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
