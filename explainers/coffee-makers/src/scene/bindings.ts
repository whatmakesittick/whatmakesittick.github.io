import { bindPresets, createLabelVisibility } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets, SceneLabelVisibility } from '@core/scene/presetBinder';
import { PRESETS, assemblyStateOf, focusParts, labelsFor } from '../state';
import type { CoffeeStore, CoffeeStoreState, Preset } from '../state';
import type { CoffeeController } from './controller';

export interface SceneTargets extends PresetTargets {
  coffee: Pick<CoffeeController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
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

function machineChangedInChapter(state: CoffeeStoreState, previous: CoffeeStoreState): boolean {
  return state.machine !== previous.machine && state.preset === previous.preset;
}

export async function bindStore(store: CoffeeStore, targets: SceneTargets): Promise<() => void> {
  const { coffee, labelVisibility, highlighter } = targets;
  const push = (state: CoffeeStoreState) => coffee.setState(assemblyStateOf(state));
  const highlight = (state: CoffeeStoreState) =>
    highlighter.setHighlight(focusParts(PRESETS[state.preset], state));
  const reframe = (state: CoffeeStoreState, previous: CoffeeStoreState) => {
    if (!machineChangedInChapter(state, previous)) return;
    coffee.views.frame(PRESETS[state.preset].camera, true, state.machine);
  };
  await coffee.build(assemblyStateOf(store.getState()));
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
    store.subscribe(reframe),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
