import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import type { Viewport } from '@core/scene/viewport';
import type { AssemblyState } from '../ids';
import { PRESETS, createAssemblyState, writeAssemblyState } from '../state';
import type { AssemblySource, Preset, StarshipCatchStore, StarshipCatchStoreState } from '../state';
import type { StarshipCatchController } from './controller';
import { RunLabels, labelLimit } from './runLabels';

export interface SceneTargets extends PresetTargets {
  starship: Pick<StarshipCatchController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
  viewport: Pick<Viewport, 'onResize'>;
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

export async function bindStore(
  store: StarshipCatchStore,
  targets: SceneTargets,
): Promise<() => void> {
  const { starship, labelVisibility, viewport } = targets;
  const assemblyState = new DoubleBufferedAssemblyState(store.getState());
  const runLabels = new RunLabels(labelVisibility);
  const push = (state: AssemblySource) => {
    const next = assemblyState.handOver(state);
    runLabels.follow(next);
    starship.setState(next);
  };
  await starship.build(assemblyState.current);
  push(store.getState());
  const unsubscribers = [
    viewport.onResize(({ width }) => runLabels.setLimit(labelLimit(width))),
    store.subscribe(push),
    bindPresets<StarshipCatchStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: starship.views,
      labels: runLabels,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
