import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import type { AssemblyState } from '../ids';
import { PRESETS, assemblyStateOf } from '../state';
import type { PipeOrganStore, PipeOrganStoreState, Preset } from '../state';
import { NOTE_VIEWS } from './cameraViews';
import type { PipeOrganController } from './controller';

export interface SceneTargets extends PresetTargets {
  organ: Pick<PipeOrganController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

class DoubleBufferedAssemblyState {
  private heldByAssembly: AssemblyState;
  private free: AssemblyState;

  constructor(state: PipeOrganStoreState) {
    this.heldByAssembly = assemblyStateOf(state);
    this.free = assemblyStateOf(state);
  }

  get current(): AssemblyState {
    return this.heldByAssembly;
  }

  handOver(state: PipeOrganStoreState): AssemblyState {
    const next = Object.assign(this.free, assemblyStateOf(state));
    this.free = this.heldByAssembly;
    this.heldByAssembly = next;
    return next;
  }
}

function noteChangedInChapter(state: PipeOrganStoreState, previous: PipeOrganStoreState): boolean {
  return state.note !== previous.note && state.preset === previous.preset;
}

export async function bindStore(store: PipeOrganStore, targets: SceneTargets): Promise<() => void> {
  const { organ, labelVisibility } = targets;
  const assemblyState = new DoubleBufferedAssemblyState(store.getState());
  const push = (state: PipeOrganStoreState) => organ.setState(assemblyState.handOver(state));
  const reframe = (state: PipeOrganStoreState, previous: PipeOrganStoreState) => {
    const { camera } = PRESETS[state.preset];
    if (noteChangedInChapter(state, previous) && NOTE_VIEWS.has(camera)) {
      organ.views.frame(camera, true);
    }
  };
  await organ.build(assemblyState.current);
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<PipeOrganStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: organ.views,
      labels: labelVisibility,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
    store.subscribe(reframe),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
