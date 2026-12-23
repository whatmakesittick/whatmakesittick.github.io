import { DoubleBuffer } from '@core/scene/doubleBuffer';
import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import { PRESETS, assemblyStateOf } from '../state';
import type { PipeOrganStore, PipeOrganStoreState, Preset } from '../state';
import { NOTE_VIEWS } from './cameraViews';
import type { PipeOrganController } from './controller';

export interface SceneTargets extends PresetTargets {
  organ: Pick<PipeOrganController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

function noteChangedInChapter(state: PipeOrganStoreState, previous: PipeOrganStoreState): boolean {
  return state.note !== previous.note && state.preset === previous.preset;
}

export async function bindStore(store: PipeOrganStore, targets: SceneTargets): Promise<() => void> {
  const { organ, labelVisibility } = targets;
  const assemblyState = new DoubleBuffer(
    () => assemblyStateOf(store.getState()),
    (free, state: PipeOrganStoreState) => Object.assign(free, assemblyStateOf(state)),
  );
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
