import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import type { AssemblyState } from '../ids';
import { PRESETS, assemblyStateOf } from '../state';
import type { AssemblySource, HoverboardStore, HoverboardStoreState, Preset } from '../state';
import type { HoverboardController } from './controller';
import { DrawnLabels } from './drawnLabels';

export interface SceneTargets extends PresetTargets {
  board: Pick<HoverboardController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

class DoubleBufferedAssemblyState {
  private heldByAssembly: AssemblyState;
  private free: AssemblyState;

  constructor(state: AssemblySource) {
    this.heldByAssembly = assemblyStateOf(state);
    this.free = assemblyStateOf(state);
  }

  get current(): AssemblyState {
    return this.heldByAssembly;
  }

  handOver(state: AssemblySource): AssemblyState {
    const next = Object.assign(this.free, assemblyStateOf(state));
    this.free = this.heldByAssembly;
    this.heldByAssembly = next;
    return next;
  }
}

export async function bindStore(
  store: HoverboardStore,
  targets: SceneTargets,
): Promise<() => void> {
  const { board, labelVisibility } = targets;
  const assemblyState = new DoubleBufferedAssemblyState(store.getState());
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
