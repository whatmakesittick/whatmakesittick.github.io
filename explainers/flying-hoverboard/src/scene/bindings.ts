import { DoubleBuffer } from '@core/scene/doubleBuffer';
import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, assemblyStateOf } from '../state';
import type { AssemblySource, HoverboardStore, HoverboardStoreState, Preset } from '../state';
import type { HoverboardController } from './controller';
import { DrawnLabels } from './drawnLabels';

export interface SceneTargets extends PresetTargets {
  board: Pick<HoverboardController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(
  store: HoverboardStore,
  targets: SceneTargets,
): Promise<() => void> {
  const { board, labelVisibility } = targets;
  const assemblyState = new DoubleBuffer(
    () => assemblyStateOf(store.getState()),
    (free, state: AssemblySource) => Object.assign(free, assemblyStateOf(state)),
  );
  const drawnLabels = new DrawnLabels(labelVisibility);
  const push = (state: HoverboardStoreState) => {
    const next = assemblyState.handOver(state);
    drawnLabels.follow(next);
    board.setState(next);
  };
  await board.build(assemblyState.current);
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<HoverboardStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: board.views,
      labels: drawnLabels,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
