import type { ExplainerStore, Playback, PlaybackState, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import type {
  AirId,
  AngleId,
  CameraView,
  MomentId,
  PackingId,
  PresetId,
  ShowChoices,
  ViewOptions,
} from '../ids';
import { FUSE } from '../model/flight';
import { CYCLE_UNITS, MOMENTS, MOMENT_STILLS, STILLS, phaseAt } from '../model/phases';
import { prefersReducedMotion } from '../reducedMotion';
import { BASE_TIMELINE } from '../timeline';
import { viewOf } from './derived';
import { PRESETS } from './presets';
import type { Preset } from './presets';

export interface FireworkFields extends ShowChoices {
  angle: AngleId;
  view: ViewOptions;
  preset: PresetId;
}

export interface FireworkOwnActions {
  setFuse(seconds: number): void;
  setPacking(packing: PackingId): void;
  setAir(air: AirId): void;
  setAngle(angle: AngleId): void;
  showMoment(moment: MomentId): void;
  showInside(cut: boolean): void;
  showTint(tint: boolean): void;
}

export type FireworkState = PlaybackState & FireworkFields;
export type FireworkStoreState = Playback & FireworkFields & FireworkOwnActions;
export type FireworkStore = ExplainerStore<FireworkStoreState>;

type Change = Partial<FireworkStoreState>;

const START_PRESET = 'box' as const satisfies PresetId;
const PLAYING_MOMENTS: readonly MomentId[] = ['climbing', 'caseBreaks', 'starsLit'];
const VIEWS_WITH_SHELL: readonly CameraView[] = ['bench', 'ride', 'pair'];

function resumesLater({ playing, pausedByPreset, phase }: FireworkStoreState): boolean {
  const ended = phase >= CYCLE_UNITS && !prefersReducedMotion();
  return playing || pausedByPreset || ended;
}

function restAt(phase: number, state: FireworkStoreState): Change {
  return { phase, playing: false, pausedByPreset: resumesLater(state) };
}

function playFrom(phase: number): Change {
  return { phase, playing: true, pausedByPreset: false };
}

function replayBurst(state: FireworkStoreState): Change {
  if (phaseAt(state.phase) !== 'fade') return {};
  const rests = prefersReducedMotion() && !state.playing;
  return rests ? restAt(MOMENTS.ballOpen, state) : playFrom(MOMENTS.starsLit);
}

function momentChange(moment: MomentId, state: FireworkStoreState): Change {
  const phase = MOMENTS[moment];
  if (prefersReducedMotion()) return restAt(MOMENT_STILLS[moment], state);
  return PLAYING_MOMENTS.includes(moment) ? playFrom(phase) : restAt(phase, state);
}

function shellChange(view: Partial<ViewOptions>, state: FireworkStoreState): Change {
  const change = { view: { ...state.view, ...view } };
  const inPicture = VIEWS_WITH_SHELL.includes(viewOf(state));
  return inPicture ? change : { ...change, ...restAt(STILLS.box, state) };
}

function playChapterAfterEnd(store: FireworkStore, cycle: number): FireworkStore {
  store.subscribe((state, previous) => {
    const ended = !previous.playing && previous.phase >= cycle;
    if (state.preset === previous.preset || !ended || state.playing) return;
    if (!prefersReducedMotion()) state.play();
  });
  return store;
}

function restOnStills(store: FireworkStore): FireworkStore {
  const { applyPreset, pause } = store.getState();
  store.setState({
    pause: () => {
      const { playing } = store.getState();
      pause();
      const { phase, preset, setPhase } = store.getState();
      if (playing && phase === PRESETS[preset].startAt) setPhase(STILLS[preset]);
    },
    applyPreset: (id) => {
      applyPreset(id);
      const { playing, preset, setPhase, resetCamera } = store.getState();
      if (playing) return;
      setPhase(STILLS[preset]);
      resetCamera();
    },
  });
  return store;
}

function openingState(): Change {
  return prefersReducedMotion() ? { phase: STILLS[START_PRESET], playing: false } : {};
}

export function createFireworkStore(
  overrides: Change = {},
  timeline: Timeline = BASE_TIMELINE,
): FireworkStore {
  const { view, speed, setup } = PRESETS[START_PRESET];
  const store = createExplainerStore<FireworkFields & FireworkOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed, view: { ...view, labels: true } },
      extend: (set, get) => ({
        ...setup,
        setFuse: (seconds) =>
          set({
            fuse: clamp(seconds, FUSE.min, FUSE.max),
            ...restAt(MOMENTS.ballOpen, get()),
          }),
        setPacking: (packing) => {
          if (packing !== get().packing) set({ packing, ...replayBurst(get()) });
        },
        setAir: (air) => {
          if (air !== get().air) set({ air, ...replayBurst(get()) });
        },
        setAngle: (angle) => {
          if (angle !== get().angle) set({ angle, ...replayBurst(get()) });
        },
        showMoment: (moment) => set(momentChange(moment, get())),
        showInside: (cut) => set(shellChange({ cut }, get())),
        showTint: (tint) => set(shellChange({ tint }, get())),
      }),
      presetState: ({ setup: chapterSetup }) => chapterSetup,
    },
    { ...openingState(), ...overrides },
  );
  return restOnStills(playChapterAfterEnd(store, timeline.cycle));
}
