import { DoubleBuffer } from '@core/scene/doubleBuffer';
import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, createAssemblyState, highlightOf, viewOf, writeAssemblyState } from '../state';
import type { ElNinoStore, ElNinoStoreState, Preset } from '../state';
import type { ElNinoController } from './controller';

export interface SceneTargets extends PresetTargets {
  elNino: Pick<ElNinoController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export async function bindStore(store: ElNinoStore, targets: SceneTargets): Promise<() => void> {
  const { elNino, labelVisibility, highlighter } = targets;
  const assemblyState = new DoubleBuffer(
    () => createAssemblyState(store.getState()),
    writeAssemblyState,
  );
  const push = (state: ElNinoStoreState) =>
    elNino.setState(assemblyState.handOver(state), viewOf(state));
  await elNino.build(assemblyState.current);
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<ElNinoStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: elNino.views,
      labels: labelVisibility,
      highlight: (_preset, state) => highlightOf(state),
    }),
    store.subscribe(
      (state) => state.link,
      () => highlighter.setHighlight(highlightOf(store.getState())),
    ),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
