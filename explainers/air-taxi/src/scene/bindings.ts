import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import type { AssemblyState } from '../ids';
import { PRESETS, createAssemblyState, writeAssemblyState } from '../state';
import type { AirTaxiStore, AirTaxiStoreState, AssemblySource, Preset } from '../state';
import type { AirTaxiController } from './controller';

export interface SceneTargets extends PresetTargets {
  airTaxi: Pick<AirTaxiController, 'build' | 'setState' | 'views'>;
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

export async function bindStore(store: AirTaxiStore, targets: SceneTargets): Promise<() => void> {
  const { airTaxi, labelVisibility } = targets;
  const assemblyState = new DoubleBufferedAssemblyState(store.getState());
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
