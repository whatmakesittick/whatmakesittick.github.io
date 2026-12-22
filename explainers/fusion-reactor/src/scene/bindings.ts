import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import type { AssemblyState } from '../ids';
import { PRESETS, createAssemblyState, writeAssemblyState } from '../state';
import type { AssemblySource, FusionStore, FusionStoreState, Preset } from '../state';
import type { FusionController } from './controller';

export interface SceneTargets extends PresetTargets {
  reactor: Pick<FusionController, 'build' | 'setState' | 'views'>;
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

export async function bindStore(store: FusionStore, targets: SceneTargets): Promise<() => void> {
  const { reactor, labelVisibility } = targets;
  const assemblyState = new DoubleBufferedAssemblyState(store.getState());
  const push = (state: AssemblySource) => reactor.setState(assemblyState.handOver(state));
  await reactor.build(assemblyState.current);
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<FusionStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: reactor.views,
      variant: ({ preset }) => PRESETS[preset].variant ?? '',
      labels: labelVisibility,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
