import type { ExplainerStore, Playback, PlaybackState, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { createExplainerStore } from '@core/store';
import { MONTH_IDS } from '../ids';
import type {
  CityId,
  DateId,
  DistanceId,
  GazeId,
  GlassesId,
  Inputs,
  MomentId,
  SightId,
  TrackId,
  ViewOptions,
} from '../ids';
import {
  EXPOSURE_RANGE,
  MIDDLE_UNIT,
  MOMENT_UNITS,
  MONTH_RANGE,
  MOON_RANGE,
  PROBE_RANGE,
  REST_UNITS,
  START_UNITS,
  TRACK_UNITS,
  bestView,
  countdownUnit,
  runOf,
  unitAt,
} from '../model';
import { prefersReducedMotion } from '../reducedMotion';
import { BASE_TIMELINE } from '../timeline';
import { DATE_PLACES, trackDayOf } from './derived';
import { followPlaybackRules } from './playbackRules';
import { PRESETS } from './presets';
import type { ChapterSetup, Preset } from './presets';
import { LAST_PLACE, LOOSE, changed, hasEnded } from './rules';
import type { Wish } from './rules';

export interface EclipseFields extends ChapterSetup {
  view: ViewOptions;
  preset: Inputs['preset'];
}

export interface EclipseOwnActions {
  setSight(sight: SightId): void;
  setProbe(kilometres: number): void;
  setDistance(distance: DistanceId): void;
  setMoon(kilometres: number): void;
  setDate(date: DateId): void;
  setMonth(index: number): void;
  setPlace(place: CityId): void;
  setTrack(track: TrackId): void;
  setCountdown(step: number): void;
  setGaze(gaze: GazeId): void;
  setGlasses(glasses: GlassesId): void;
  setMoment(moment: MomentId): void;
  setExposure(step: number): void;
}

export type EclipseState = PlaybackState & EclipseFields;
export type EclipseStoreState = Playback & EclipseFields & EclipseOwnActions;
export type EclipseStore = ExplainerStore<EclipseStoreState>;
export type Change = Partial<EclipseStoreState>;

const START_PRESET = 'shadow';
const TELESCOPE_AT_TARIFA = { sight: 'sun', event: 'aug2', place: 'tarifa', moonKm: null } as const;
const NO_CRESCENTS = { from: 30, to: 70 } as const;
const CORONA_SHOWN = { from: 44, to: 56 } as const;
const PINK_RIM_UNIT = 44;

function within(unit: number, { from, to }: Readonly<Record<'from' | 'to', number>>): boolean {
  return unit >= from && unit <= to;
}

function resting(state: EclipseStoreState): Change {
  const resumesLater =
    state.playing || state.pausedByPreset || (hasEnded(state) && !prefersReducedMotion());
  return { playing: false, pausedByPreset: resumesLater };
}

function still(state: EclipseStoreState, wish: Wish, unit?: number): Change {
  return { ...changed(state, wish, unit), ...resting(state) };
}

function running(state: EclipseStoreState, wish: Wish, start: number, rest: number): Change {
  if (prefersReducedMotion()) return still(state, wish, rest);
  return { ...changed(state, wish, start), playing: true, pausedByPreset: false };
}

function inRange(value: number, { min, max }: Readonly<Record<'min' | 'max', number>>): number {
  return clamp(value, min, max);
}

function placeChange(place: CityId, state: EclipseStoreState): Change {
  const event = trackDayOf(state.event);
  const seen = { sight: 'space', event, place, distance: 'near', probeKm: null } as const;
  const { ut } = bestView(event, place);
  return still(state, { ...seen, pinned: true }, unitAt(ut, runOf({ ...seen, moonKm: null })));
}

function trackChange(event: TrackId, state: EclipseStoreState): Change {
  const { start, rest } = TRACK_UNITS[event];
  const place = event === 'last' ? LAST_PLACE : TELESCOPE_AT_TARIFA.place;
  return running(state, { sight: 'space', event, place, distance: 'near', ...LOOSE }, start, rest);
}

function gazeChange(gaze: GazeId, state: EclipseStoreState): Change {
  const view = gaze === 'floor' ? { glasses: false } : {};
  const next = changed(state, { sight: 'ground', gaze, view });
  const gone = gaze === 'floor' && within(next.phase, NO_CRESCENTS);
  return gone ? { ...next, phase: START_UNITS.ground } : next;
}

function exposureChange(exposure: number, state: EclipseStoreState): Change {
  const next = changed(state, { ...TELESCOPE_AT_TARIFA, exposure });
  const phase = within(next.phase, CORONA_SHOWN) ? next.phase : PINK_RIM_UNIT;
  return { ...next, ...resting(state), phase };
}

function openingState(): Change {
  return { phase: REST_UNITS[START_PRESET], playing: !prefersReducedMotion() };
}

export function createEclipseStore(
  overrides: Change = {},
  timeline: Timeline = BASE_TIMELINE,
): EclipseStore {
  const { view, speed, setup } = PRESETS[START_PRESET];
  const store = createExplainerStore<EclipseFields & EclipseOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed, view: { ...view, labels: true } },
      extend: (set, get) => ({
        ...setup,
        setSight: (sight) => set(changed(get(), { sight })),
        setProbe: (kilometres) =>
          set(
            still(
              get(),
              {
                sight: 'space',
                event: 'aug2',
                distance: 'near',
                pinned: false,
                probeKm: inRange(kilometres, PROBE_RANGE),
              },
              MIDDLE_UNIT,
            ),
          ),
        setDistance: (distance) => set(changed(get(), { sight: 'space', distance, ...LOOSE })),
        setMoon: (kilometres) =>
          set(
            still(
              get(),
              {
                sight: 'sun',
                event: 'aug2',
                place: DATE_PLACES.aug2,
                moonKm: inRange(kilometres, MOON_RANGE),
              },
              MIDDLE_UNIT,
            ),
          ),
        setDate: (event) =>
          set(
            still(
              get(),
              { sight: 'sun', event, place: DATE_PLACES[event], moonKm: null },
              MIDDLE_UNIT,
            ),
          ),
        setMonth: (index) =>
          set(
            still(
              get(),
              {
                sight: 'space',
                event: MONTH_IDS[inRange(index, MONTH_RANGE)],
                place: DATE_PLACES.aug2,
                distance: 'near',
                ...LOOSE,
              },
              MIDDLE_UNIT,
            ),
          ),
        setPlace: (place) => set(placeChange(place, get())),
        setTrack: (track) => set(trackChange(track, get())),
        setCountdown: (step) => set(still(get(), { sight: 'ground' }, countdownUnit(step))),
        setGaze: (gaze) => set(gazeChange(gaze, get())),
        setGlasses: (glasses) =>
          set(
            changed(get(), { sight: 'ground', gaze: 'sky', view: { glasses: glasses === 'on' } }),
          ),
        setMoment: (moment) => set(still(get(), TELESCOPE_AT_TARIFA, MOMENT_UNITS[moment])),
        setExposure: (step) => set(exposureChange(inRange(step, EXPOSURE_RANGE), get())),
      }),
      presetState: ({ setup: chapterSetup }) => chapterSetup,
    },
    { ...openingState(), ...overrides },
  );
  return followPlaybackRules(store, timeline);
}
