import type { ExplainerStore, Playback, Timeline } from '@core/explainer';
import { clamp } from '@core/math';
import { prefersReducedMotion } from '@core/reducedMotion';
import { createExplainerStore } from '@core/store';
import type {
  CaptureId,
  CityId,
  FilterId,
  ImfId,
  LinesId,
  MomentId,
  PresetId,
  SightId,
  StormId,
  ViewOptions,
} from '../ids';
import {
  ENERGY_RANGE,
  EXPOSURE_RANGE,
  KP_RANGE,
  MOMENT_UNITS,
  REST_UNITS,
  STAND_RANGE,
  START_UNITS,
  STORM_KP,
  WIND_RANGE,
} from '../model';
import { BASE_TIMELINE } from '../timeline';
import { followPlaybackRules } from './playbackRules';
import { OPENING_VIEW, PRESETS, START_PRESET } from './presets';
import type { ChapterSetup, Preset } from './presets';
import {
  CAPTURE_UNITS,
  NIGHT_LIGHT,
  NIGHT_RING,
  STAND_UNITS,
  changed,
  hasEnded,
  unitWithin,
} from './rules';
import type { UnitSpan, Wish } from './rules';

export interface AuroraFields extends ChapterSetup {
  view: ViewOptions;
  preset: PresetId;
}

export interface AuroraOwnActions {
  setSight(sight: SightId): void;
  setImf(imf: ImfId): void;
  setWind(kms: number): void;
  setMoment(moment: MomentId): void;
  setKp(kp: number): void;
  setStorm(storm: StormId): void;
  setCity(city: CityId): void;
  setEnergy(step: number): void;
  setFilter(filter: FilterId): void;
  setLines(lines: LinesId): void;
  setStand(kilometres: number): void;
  setCapture(capture: CaptureId): void;
  setExposure(step: number): void;
}

export type AuroraStoreState = Playback & AuroraFields & AuroraOwnActions;
export type AuroraStore = ExplainerStore<AuroraStoreState>;
type Change = Partial<AuroraStoreState>;

const LIGHT_UNIT = START_UNITS.colours;
const STORMS: Readonly<Record<StormId, number | null>> = { night: null, may2024: STORM_KP };

function inRange(value: number, { min, max }: Readonly<Record<'min' | 'max', number>>): number {
  return clamp(value, min, max);
}

function resting(state: AuroraStoreState): Change {
  const resumesLater =
    state.playing || state.pausedByPreset || (hasEnded(state) && !prefersReducedMotion());
  return { playing: false, pausedByPreset: resumesLater };
}

function moving(state: AuroraStoreState, wish: Wish, span?: UnitSpan): Change {
  const phase = span ? unitWithin(state.phase, span) : state.phase;
  return { ...changed(state, wish), phase };
}

function still(state: AuroraStoreState, wish: Wish, unit = state.phase): Change {
  return { ...changed(state, wish), ...resting(state), phase: unit };
}

function openingState(): Change {
  const quiet = prefersReducedMotion();
  return { phase: (quiet ? REST_UNITS : START_UNITS)[START_PRESET], playing: !quiet };
}

export function createAuroraStore(
  overrides: Change = {},
  timeline: Timeline = BASE_TIMELINE,
): AuroraStore {
  const { speed, setup } = PRESETS[START_PRESET];
  const store = createExplainerStore<AuroraFields & AuroraOwnActions, Preset>(
    {
      timeline,
      presets: PRESETS,
      defaults: { preset: START_PRESET, speed, view: OPENING_VIEW },
      extend: (set, get) => {
        const move = (wish: Wish, span?: UnitSpan) => set(moving(get(), wish, span));
        const rest = (wish: Wish, unit?: number) => set(still(get(), wish, unit));
        return {
          ...setup,
          setSight: (sight) => move({ sight }),
          setImf: (imf) => move({ sight: 'field', imf }),
          setWind: (kms) => move({ sight: 'field', windKms: inRange(kms, WIND_RANGE) }),
          setMoment: (moment) => rest({ ...NIGHT_RING, imf: 'south' }, MOMENT_UNITS[moment]),
          setKp: (kp) => rest({ ...NIGHT_LIGHT, sight: 'orbit', kp: inRange(kp, KP_RANGE) }),
          setStorm: (storm) => rest({ ...NIGHT_LIGHT, sight: 'orbit', kp: STORMS[storm] }),
          setCity: (city) => rest({ ...NIGHT_LIGHT, sight: 'orbit', city, turned: true }),
          setEnergy: (step) =>
            rest(
              { ...NIGHT_RING, sight: 'orbit', energyStep: inRange(step, ENERGY_RANGE) },
              LIGHT_UNIT,
            ),
          setFilter: (filter) => rest({ ...NIGHT_RING, sight: 'orbit', filter }, LIGHT_UNIT),
          setLines: (lines) => move({ sight: 'ground', view: { lines: lines === 'on' } }),
          setStand: (kilometres) =>
            move({ sight: 'ground', standKm: inRange(kilometres, STAND_RANGE) }, STAND_UNITS),
          setCapture: (capture) => move({ sight: 'ground', capture }, CAPTURE_UNITS),
          setExposure: (step) =>
            move(
              { sight: 'ground', capture: 'camera', exposureStep: inRange(step, EXPOSURE_RANGE) },
              CAPTURE_UNITS,
            ),
        };
      },
      presetState: ({ setup: chapterSetup }) => chapterSetup,
    },
    { ...openingState(), ...overrides },
  );
  return followPlaybackRules(store);
}
