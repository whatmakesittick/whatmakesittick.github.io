import type { ExplainerStore, Playback, PlaybackState, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import type { EngineId, FramingId, LookId, PresetId, SealId, StagingId, ViewOptions } from '../ids';
import {
  CYCLE,
  OPENING_UNIT,
  PASS_RANGE,
  REAL_PASS,
  REST_UNITS,
  burnUnit,
  descentUnit,
  fillUnit,
  momentUnit,
} from '../model';
import { prefersReducedMotion } from '../reducedMotion';
import { BASE_TIMELINE } from '../timeline';
import { followPlaybackRules } from './playbackRules';
import { PRESETS } from './presets';
import type { ChapterSetup, Preset } from './presets';

export interface ArtemisFields extends ChapterSetup {
  view: ViewOptions;
  preset: PresetId;
}

export interface ArtemisOwnActions {
  setLook(look: LookId): void;
  setFill(minutes: number): void;
  setSeal(seal: SealId): void;
  setBurn(seconds: number): void;
  setEngine(engine: EngineId): void;
  setStaging(staging: StagingId): void;
  setPass(kilometres: number): void;
  setFraming(framing: FramingId): void;
  setDescent(seconds: number): void;
}

export type ArtemisState = PlaybackState & ArtemisFields;
export type ArtemisStoreState = Playback & ArtemisFields & ArtemisOwnActions;
export type ArtemisStore = ExplainerStore<ArtemisStoreState>;

export type Change = Partial<ArtemisStoreState>;

interface Span {
  readonly from: number;
  readonly to: number;
}

const START_PRESET = 'cold' as const satisfies PresetId;

export const TRIP: Span = { from: 54.5, to: CYCLE };
const FITTING_SHOWN: Span = { from: 1, to: 8 };
const ENGINES_SHOWN: Span = { from: 15.5, to: 43.5 };
const BEHIND_THE_MOON: Span = { from: 67.6, to: 76 };

const FITTING_UNIT = 3;
const ENGINES_UNIT = 36;
const STAGING_UNIT = 30;
const PATH_UNIT = 63;
const BESIDE_UNIT = 70;

export const STAGING_STILL = 43.6;
export const BESIDE_STILL = REST_UNITS.moon;

export const REAL_FLIGHT = { staging: 'drop', pass: REAL_PASS } as const;

function within(unit: number, { from, to }: Span): boolean {
  return unit >= from && unit <= to;
}

export function placed(phase: number, { framing }: Pick<ArtemisState, 'framing'>): Change {
  return { phase, detail: false, framing: within(phase, TRIP) ? framing : 'beside' };
}

function resumesLater({ playing, pausedByPreset, phase }: ArtemisStoreState): boolean {
  const ended = phase >= CYCLE && !prefersReducedMotion();
  return playing || pausedByPreset || ended;
}

function resting(state: ArtemisStoreState): Change {
  return { playing: false, pausedByPreset: resumesLater(state) };
}

function restAt(phase: number, state: ArtemisStoreState): Change {
  return { ...placed(phase, state), ...resting(state) };
}

function playFrom(phase: number, still: number, state: ArtemisStoreState): Change {
  if (prefersReducedMotion()) return restAt(still, state);
  return { ...placed(phase, state), playing: true, pausedByPreset: false };
}

function closeUp(span: Span, unit: number, state: ArtemisStoreState): Change {
  const phase = within(state.phase, span) ? state.phase : unit;
  return { ...restAt(phase, state), framing: 'beside', detail: true };
}

function engineChange(engine: EngineId, state: ArtemisStoreState): Change {
  if (state.engine === engine) return { engine: null, detail: false };
  return { engine, ...closeUp(ENGINES_SHOWN, ENGINES_UNIT, state) };
}

function stagingChange(staging: StagingId, state: ArtemisStoreState): Change {
  return { staging, pass: REAL_PASS, ...playFrom(STAGING_UNIT, STAGING_STILL, state) };
}

function passChange(kilometres: number, state: ArtemisStoreState): Change {
  return {
    staging: 'drop',
    pass: clamp(kilometres, PASS_RANGE.min, PASS_RANGE.max),
    ...restAt(momentUnit('closest'), state),
    framing: 'path',
  };
}

function framingChange(framing: FramingId, state: ArtemisStoreState): Change {
  const wanted = { staging: 'drop', framing, detail: false } as const;
  const onTheWay = state.staging === 'drop';
  if (framing === 'path') {
    return onTheWay && within(state.phase, TRIP) ? wanted : { ...wanted, phase: PATH_UNIT };
  }
  if (onTheWay && within(state.phase, BEHIND_THE_MOON)) return wanted;
  return { ...wanted, ...playFrom(BESIDE_UNIT, BESIDE_STILL, { ...state, framing }) };
}

function openingState(): Change {
  const still = prefersReducedMotion();
  return {
    phase: still ? REST_UNITS[START_PRESET] : OPENING_UNIT,
    playing: !still,
  };
}

export function createArtemisStore(
  overrides: Change = {},
  timeline: Timeline = BASE_TIMELINE,
): ArtemisStore {
  const { view, speed, setup } = PRESETS[START_PRESET];
  const store = createExplainerStore<ArtemisFields & ArtemisOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed, view: { ...view, labels: true } },
      extend: (set, get) => ({
        ...setup,
        setLook: (look) => set({ look }),
        setFill: (minutes) => set({ look: 'cut', ...restAt(fillUnit(minutes), get()) }),
        setSeal: (seal) =>
          set({ seal, engine: null, ...closeUp(FITTING_SHOWN, FITTING_UNIT, get()) }),
        setBurn: (seconds) => set(restAt(burnUnit(seconds), get())),
        setEngine: (engine) => set(engineChange(engine, get())),
        setStaging: (staging) => set(stagingChange(staging, get())),
        setPass: (kilometres) => set(passChange(kilometres, get())),
        setFraming: (framing) => set(framingChange(framing, get())),
        setDescent: (seconds) => set({ ...REAL_FLIGHT, ...restAt(descentUnit(seconds), get()) }),
      }),
      presetState: ({ setup: chapterSetup }) => chapterSetup,
    },
    { ...openingState(), ...overrides },
  );
  return followPlaybackRules(store, timeline);
}
