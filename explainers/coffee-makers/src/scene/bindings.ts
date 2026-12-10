import { bindPresets, createLabelVisibility } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets, SceneLabelVisibility } from '@core/scene/presetBinder';
import type { AssemblyState } from '../ids';
import { PRESETS, assemblyStateOf, focusParts, labelsFor } from '../state';
import type { CoffeeStore, CoffeeStoreState, Preset } from '../state';
import type { CoffeeController } from './controller';

export interface SceneTargets extends PresetTargets {
  coffee: Pick<CoffeeController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

export class DoubleBufferedAssemblyState {
  private heldByAssembly: AssemblyState;
  private free: AssemblyState;

  constructor(source: CoffeeStoreState) {
    this.heldByAssembly = assemblyStateOf(source);
    this.free = assemblyStateOf(source);
  }

  handOver(state: CoffeeStoreState): AssemblyState {
    const next = Object.assign(this.free, assemblyStateOf(state));
    this.free = this.heldByAssembly;
    this.heldByAssembly = next;
    return next;
  }
}

type LabelShell = Parameters<typeof createLabelVisibility>[0];

export function machineLabelPolicy(
  inner: SceneLabelVisibility,
  store: CoffeeStore,
): SceneLabelVisibility {
  let wanted: ReadonlySet<string> = new Set();
  let pinned: ReadonlySet<string> = new Set();
  const apply = () => {
    const { machine } = store.getState();
    const filter = (set: ReadonlySet<string>) =>
      new Set<string>(labelsFor([...set] as Parameters<typeof labelsFor>[0], machine));
    inner.setWanted(filter(wanted), filter(pinned));
  };
  const unsubscribe = store.subscribe((state) => state.machine, apply);
  return {
    setWanted: (nextWanted, nextPinned) => {
      wanted = nextWanted;
      pinned = nextPinned;
      apply();
    },
    dispose: () => {
      unsubscribe();
      inner.dispose();
    },
  };
}

export function createMachineLabels(
  shell: LabelShell,
  store: CoffeeStore,
  priority: readonly string[],
) {
  return machineLabelPolicy(createLabelVisibility(shell, priority), store);
}

export async function bindStore(store: CoffeeStore, targets: SceneTargets): Promise<() => void> {
  const { coffee, labelVisibility, highlighter } = targets;
  const assemblyState = new DoubleBufferedAssemblyState(store.getState());
  const push = (state: CoffeeStoreState) => coffee.setState(assemblyState.handOver(state));
  const highlight = (state: CoffeeStoreState) =>
    highlighter.setHighlight(focusParts(PRESETS[state.preset], state));
  await coffee.build(assemblyState.handOver(store.getState()));
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    store.subscribe(
      (state) => [state.machine, state.pathStep] as const,
      () => highlight(store.getState()),
      { equalityFn: (a, b) => a[0] === b[0] && a[1] === b[1] },
    ),
    bindPresets<CoffeeStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: coffee.views,
      labels: labelVisibility,
      variant: (state) => state.machine,
      highlight: (preset, state) => focusParts(preset, state),
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
