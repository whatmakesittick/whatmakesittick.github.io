import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import type { AssemblyState } from '../ids';
import { PRESETS, createAssemblyState, writeAssemblyState } from '../state';
import type { AssemblySource, Preset, TunnelStore, TunnelStoreState } from '../state';
import type { TunnelController } from './controller';
import { ViewLabels } from './viewLabels';

export interface SceneTargets extends PresetTargets {
  tunnel: Pick<TunnelController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

class DoubleBufferedAssemblyState {
  private heldByAssembly: AssemblyState;
  private free: AssemblyState;

  constructor(source: AssemblySource) {
    this.heldByAssembly = createAssemblyState(source);
    this.free = createAssemblyState(source);
  }

  get current(): AssemblyState {
    return this.heldByAssembly;
  }

  handOver(source: AssemblySource): AssemblyState {
    const next = writeAssemblyState(this.free, source);
    this.free = this.heldByAssembly;
    this.heldByAssembly = next;
    return next;
  }
}

export async function bindStore(store: TunnelStore, targets: SceneTargets): Promise<() => void> {
  const { tunnel, labelVisibility } = targets;
  const assemblyState = new DoubleBufferedAssemblyState(store.getState());
  const labels = new ViewLabels(labelVisibility);
  const push = (state: AssemblySource) => {
    const next = assemblyState.handOver(state);
    labels.follow(next);
    tunnel.setState(next);
  };
  await tunnel.build(assemblyState.current);
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<TunnelStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: tunnel.views,
      labels,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
