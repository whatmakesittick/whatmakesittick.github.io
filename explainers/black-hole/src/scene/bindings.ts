import { DoubleBuffer } from '@core/scene/doubleBuffer';
import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import type { AssemblyState } from '../ids';
import { DEFAULT_VIEW, PRESETS } from '../state';
import type { BlackHoleState, BlackHoleStore, BlackHoleStoreState, Preset } from '../state';
import type { BlackHoleController } from './controller';

export interface SceneTargets extends PresetTargets {
  blackHole: BlackHoleController;
  labelVisibility: LabelPolicy;
}

function blankState(): AssemblyState {
  return { phase: 0, playing: false, view: DEFAULT_VIEW };
}

function copyInto(target: AssemblyState, state: BlackHoleState): AssemblyState {
  target.phase = state.phase;
  target.playing = state.playing;
  target.view = state.view;
  return target;
}

export function bindStore(store: BlackHoleStore, targets: SceneTargets): () => void {
  const { blackHole, labelVisibility } = targets;
  const assemblyState = new DoubleBuffer(blankState, copyInto);
  const push = (state: BlackHoleState) => blackHole.setState(assemblyState.handOver(state));
  blackHole.build(assemblyState.handOver(store.getState()));
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<BlackHoleStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: blackHole.views,
      labels: labelVisibility,
      prepare: push,
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
