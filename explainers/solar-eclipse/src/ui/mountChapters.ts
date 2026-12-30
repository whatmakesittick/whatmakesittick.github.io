import { t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import { dayText, placeTime } from '../dates';
import { MONTH_IDS } from '../ids';
import type { Probe } from '../ids';
import {
  COUNTDOWN_RANGE,
  EVENTS,
  EXPOSURE_RANGE,
  MIDDLE_UNIT,
  MONTH_RANGE,
  MOON_RANGE,
  PROBE_RANGE,
  START_UNITS,
  TRACK_FACTS,
  bestView,
  clockHoursOf,
  countdownStep,
  probeAt,
} from '../model';
import type { BestView, TrackFacts } from '../model';
import { PRESETS, deepestLook, discsDay, monthOf, tarifaUt, trackDayOf } from '../state';
import type { EclipseStore, EclipseStoreState } from '../state';
import {
  aboutSpeedText,
  exposureText,
  glassesText,
  heightText,
  kilometresText,
  lastsText,
  lightText,
  missText,
  moonDistanceText,
  outcomeText,
  percentText,
  rounded,
  sizeText,
  widthText,
} from './format';
import { countdownText, feelText, lookAtTarifa } from './theDark';

type Choices = readonly Partial<EclipseStoreState>[];

const EVERY_PROBE: Choices = [
  { probeKm: null },
  ...[150, 1000, PROBE_RANGE.max].map((probeKm) => ({ probeKm })),
];
const EVERY_SIZE: Choices = [
  { moonKm: null },
  ...[MOON_RANGE.min, 383_000, 385_000, 387_000, MOON_RANGE.max].map((moonKm) => ({ moonKm })),
];
const EVERY_MONTH: Choices = MONTH_IDS.map((event) => ({ event }));
const EVERY_PLACE: Choices = [
  { event: 'aug2', place: 'tarifa' },
  { event: 'aug2', place: 'madrid' },
  { event: 'last', place: 'leon' },
  { event: 'last', place: 'madrid' },
  { event: 'last', place: 'mecca' },
];
const EVERY_EXPOSURE: Choices = [
  ...Array.from({ length: EXPOSURE_RANGE.max + 1 }, (_, exposure) => ({ exposure })),
  ...[START_UNITS.corona, MIDDLE_UNIT].map((phase) => ({ ...PRESETS.corona.setup, phase })),
];

function rehearsing(store: EclipseStore, choices: Choices): EclipseStore {
  const rehearse = () => choices.map((choice) => ({ ...store.getState(), ...choice }));
  return { ...store, rehearse };
}

function probeOnTheDay(kilometres: number): Probe {
  return probeAt('aug2', EVENTS.aug2.nearestUt, kilometres);
}

function mountShadow(root: Document, store: EclipseStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'shadow'), rehearsing(store, EVERY_PROBE), {
    control: 'probe',
    range: PROBE_RANGE,
    select: ({ probeKm }) => [probeKm ?? PROBE_RANGE.min] as const,
    value: ([kilometres]) => kilometres,
    format: ([kilometres]) => kilometresText(kilometres),
    set: (state, kilometres) => state.setProbe(kilometres),
    readouts: {
      probeCovered: ([kilometres]) => {
        const { covered, where } = probeOnTheDay(kilometres);
        return percentText(covered, where === 'dark');
      },
      probeWhere: ([kilometres]) => t(`units.where.${probeOnTheDay(kilometres).where}`),
    },
  });
}

function mountDiscs(root: Document, store: EclipseStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'discs'), rehearsing(store, EVERY_SIZE), {
    control: 'moon',
    range: MOON_RANGE,
    select: (state) => {
      const day = discsDay(state);
      return [
        state.moonKm ?? rounded(EVENTS[day.event].moonKm, MOON_RANGE.step),
        deepestLook(day, state.moonKm).ratio,
        deepestLook(day, state.moonKm).kind,
      ] as const;
    },
    value: ([kilometres]) => kilometres,
    format: ([kilometres]) => kilometresText(kilometres),
    set: (state, kilometres) => state.setMoon(kilometres),
    readouts: {
      moonSize: ([, ratio]) => sizeText(ratio),
      moonOutcome: ([, , kind]) => outcomeText(kind),
    },
  });
}

function mountMonths(root: Document, store: EclipseStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'months'), rehearsing(store, EVERY_MONTH), {
    control: 'month',
    range: MONTH_RANGE,
    select: ({ event }) => [monthOf(event)] as const,
    value: ([month]) => MONTH_IDS.indexOf(month),
    format: ([month]) => dayText(month),
    set: (state, index) => state.setMonth(index),
    readouts: {
      monthMiss: ([month]) => missText(EVENTS[month].missKm),
      monthResult: ([month]) => t(`units.result.${EVENTS[month].result}`),
    },
  });
}

function placeView({ event, place }: EclipseStoreState): BestView {
  return bestView(trackDayOf(event), place);
}

function deepestTime(state: EclipseStoreState): string {
  const event = trackDayOf(state.event);
  const { ut, sunIsUp } = placeView(state);
  const hours = clockHoursOf(state.place, event) ?? 0;
  if (!sunIsUp) return t('units.sunDown');
  return t('units.clock.local', { time: placeTime(event, ut, hours) });
}

function trackFacts({ event }: EclipseStoreState): TrackFacts {
  return TRACK_FACTS[trackDayOf(event)];
}

function mountTrack(root: Document, store: EclipseStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'track'), rehearsing(store, EVERY_PLACE), {
    placeDark: (state) => lastsText(placeView(state).seconds),
    placeCovered: (state) => {
      const { covered, seconds } = placeView(state);
      return percentText(covered, seconds > 0);
    },
    placeTime: deepestTime,
    placeHeight: (state) => heightText(placeView(state)),
    trackLongest: (state) => lastsText(trackFacts(state).seconds),
    trackWidth: (state) => widthText(trackFacts(state).widthKm),
    trackSpeed: (state) => aboutSpeedText(trackFacts(state).speedKmh),
    trackMoon: (state) => moonDistanceText(trackFacts(state).moonKm),
  });
}

function mountGround(root: Document, store: EclipseStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'ground'), store, {
    control: 'countdown',
    range: COUNTDOWN_RANGE,
    select: (state) => [tarifaUt(state)] as const,
    value: ([ut]) => countdownStep(ut),
    format: ([ut]) => countdownText(ut),
    set: (state, step) => state.setCountdown(step),
    readouts: {
      countdownCovered: ([ut]) => {
        const { covered, dark } = lookAtTarifa(ut);
        return percentText(covered, dark);
      },
      countdownLight: ([ut]) => lightText(lookAtTarifa(ut).left),
      countdownFeel: ([ut]) => feelText(ut),
      countdownGlasses: ([ut]) => glassesText(lookAtTarifa(ut).eyes),
    },
  });
}

const SHOWN_BEST = [
  [2, 'pink'],
  [5, 'inner'],
  [8, 'streamers'],
  [EXPOSURE_RANGE.max, 'outer'],
] as const;

function shownBest(exposure: number): (typeof SHOWN_BEST)[number][1] {
  return (SHOWN_BEST.find(([last]) => exposure <= last) ?? SHOWN_BEST[0])[1];
}

function mountCorona(root: Document, store: EclipseStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'corona'), rehearsing(store, EVERY_EXPOSURE), {
    control: 'exposure',
    range: EXPOSURE_RANGE,
    select: (state) => [state.exposure, lookAtTarifa(tarifaUt(state)).eyes] as const,
    value: ([exposure]) => exposure,
    format: ([exposure]) => exposureText(exposure),
    set: (state, exposure) => state.setExposure(exposure),
    readouts: {
      exposureShows: ([exposure]) => t(`units.shows.${shownBest(exposure)}`),
      exposureLost: ([exposure]) => t(`units.lost.${shownBest(exposure)}`),
      exposureGlasses: ([, eyes]) => glassesText(eyes),
    },
  });
}

export function mountEclipseUi(root: Document, store: EclipseStore): Disposer {
  return disposeAll(
    [mountShadow, mountDiscs, mountMonths, mountTrack, mountGround, mountCorona].map((mount) =>
      mount(root, store),
    ),
  );
}
