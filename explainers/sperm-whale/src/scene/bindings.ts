import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import type { AssemblyState } from '../ids';
import { PRESETS, assemblyStateOf } from '../state';
import type { Preset, WhaleStore, WhaleStoreState } from '../state';
import type { WhaleController } from './controller';

export interface SceneTargets extends PresetTargets {
  whale: Pick<WhaleController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export class DoubleBufferedAssemblyState {
  private heldByAssembly: AssemblyState;
  private free: AssemblyState;

  constructor(source: WhaleStoreState) {
    this.heldByAssembly = assemblyStateOf(source);
    this.free = assemblyStateOf(source);
  }

  handOver(state: WhaleStoreState): AssemblyState {
    const next = Object.assign(this.free, assemblyStateOf(state));
    this.free = this.heldByAssembly;
    this.heldByAssembly = next;
    return next;
  }
}

export async function bindStore(store: WhaleStore, targets: SceneTargets): Promise<() => void> {
  const { whale, labelVisibility } = targets;
  const assemblyState = new DoubleBufferedAssemblyState(store.getState());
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
