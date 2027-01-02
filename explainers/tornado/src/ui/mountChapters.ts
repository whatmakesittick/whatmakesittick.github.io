import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { queryAll, setAttributes } from '@core/ui/dom';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import type { NumericRange } from '@core/ui/range';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import { watch } from '@core/ui/subscribe';
import { RECORD_IDS } from '../ids';
import type { PresetId } from '../ids';
import { REST_UNITS } from '../model/clock';
import { GUST_RANGE } from '../model/damage';
import { SPREAD_RANGE } from '../model/funnel';
import { RADAR_RANGE, beamAt } from '../model/radar';
import { tornadoOf } from '../model/tornado';
import { RING_RANGE, SWIRL_RANGE, ringAt, ringOfSlider } from '../model/vortex';
import { SHEAR_RANGE } from '../model/wind';
import type { Change, TornadoStore, TornadoStoreState } from '../state';
import {
  baseText,
  beamHeightText,
  beamWidthText,
  damageText,
  distanceText,
  gustText,
  pushText,
  recordText,
  ringText,
  sameWindText,
  shearText,
  sightText,
  spreadText,
  stepText,
  stormText,
  swirlText,
  tipText,
  turnText,
  windText,
} from './format';
import { mountRadarSwitch } from './radarSwitch';
import { shownWidth, shownWind } from './readouts';

const LEGEND_ROWS = '.radar-legend [data-signal]';
const OFF = 'data-off';

function everyStep({ min, max, step }: NumericRange): readonly number[] {
  return Array.from({ length: Math.round((max - min) / step) + 1 }, (_, at) => min + at * step);
}

function rehearsing(store: TornadoStore, trials: readonly Change[]): TornadoStore {
  const rehearse = (): TornadoStoreState[] =>
    trials.map((trial) => ({ ...store.getState(), held: true, ...trial }));
  return { ...store, rehearse };
}

function dayIn(preset: PresetId, store: TornadoStore): readonly Change[] {
  return store.rehearse().map(({ phase }) => ({ preset, held: false, phase }));
}

function mountStorm(root: Document, store: TornadoStore): Disposer {
  const trials = everyStep(SHEAR_RANGE).map((shearMs) => ({ shearMs }));
  return mountRangeWidget(chapterElement(root, 'storm'), rehearsing(store, trials), {
    control: 'shear',
    range: SHEAR_RANGE,
    select: ({ shearMs }) => [shearMs] as const,
    value: ([shearMs]) => shearMs,
    format: ([shearMs]) => shearText(shearMs),
    set: (state, shearMs) => state.setShear(shearMs),
    readouts: {
      shearKind: ([shearMs]) => stormText('name', shearMs),
      shearRain: ([shearMs]) => stormText('rain', shearMs),
      shearLife: ([shearMs]) => stormText('life', shearMs),
    },
  });
}

function mountSpin(root: Document, store: TornadoStore): Disposer {
  const trials = everyStep(RING_RANGE).map((ringM) => ({ ringM }));
  return mountRangeWidget(chapterElement(root, 'spin'), rehearsing(store, trials), {
    control: 'ring',
    range: RING_RANGE,
    select: ({ ringM }) => [ringM] as const,
    value: ([ringM]) => ringOfSlider(ringM),
    format: ([ringM]) => ringText(ringM),
    set: (state, slider) => state.setRing(slider),
    readouts: {
      ringSpeed: ([ringM]) => windText(ringAt(ringM).speedMs),
      ringTurn: ([ringM]) => turnText(ringAt(ringM)),
    },
  });
}

function inChapter(id: PresetId, state: TornadoStoreState): TornadoStoreState {
  if (state.preset === id) return state;
  return { ...state, preset: id, held: true, phase: REST_UNITS[id] };
}

function funnelTexts(now: TornadoStoreState): readonly [funnel: string, wind: string] {
  const state = inChapter('funnel', now);
  const tornado = tornadoOf(state, state.phase);
  const isOfTheDay = !state.held || state.phase !== REST_UNITS.funnel;
  const wind = isOfTheDay ? windText(tornado.windMs) : sameWindText(tornado.windMs);
  return [tipText(tornado), wind];
}

function mountFunnel(root: Document, store: TornadoStore): Disposer {
  const trials = everyStep(SPREAD_RANGE).map((spreadC): Change => ({ preset: 'funnel', spreadC }));
  return mountRangeWidget(
    chapterElement(root, 'funnel'),
    rehearsing(store, [...trials, ...dayIn('funnel', store)]),
    {
      control: 'spread',
      range: SPREAD_RANGE,
      select: (state) => [state.spreadC, ...funnelTexts(state)] as const,
      value: ([spreadC]) => spreadC,
      format: ([spreadC]) => spreadText(spreadC),
      set: (state, spreadC) => state.setSpread(spreadC),
      readouts: {
        spreadBase: ([spreadC]) => baseText(spreadC),
        spreadFunnel: ([, funnel]) => funnel,
        spreadWind: ([, , wind]) => wind,
      },
    },
  );
}

function shownSwirl({ stand, record, swirl }: TornadoStoreState): number {
  return stand === 'compare' && record === 'elReno' ? SWIRL_RANGE.max : swirl;
}

function mountInside(root: Document, store: TornadoStore): Disposer {
  const chapter = chapterElement(root, 'inside');
  const swirls = everyStep(SWIRL_RANGE).map((swirl) => ({ swirl }));
  const records = RECORD_IDS.map((record) => ({ record }));
  return disposeAll([
    mountRangeWidget(chapter, rehearsing(store, swirls), {
      control: 'swirl',
      range: SWIRL_RANGE,
      select: (state) => [shownSwirl(state)] as const,
      value: ([swirl]) => swirl,
      format: ([swirl]) => swirlText('name', swirl),
      set: (state, swirl) => state.setSwirl(swirl),
      readouts: {
        swirlMiddle: ([swirl]) => swirlText('middle', swirl),
        swirlWidth: ([swirl]) => swirlText('width', swirl),
      },
    }),
    mountLiveReadouts(chapter, rehearsing(store, records), {
      recordWidth: ({ record }) => recordText('width', record),
      recordWind: ({ record }) => recordText('wind', record),
      recordRating: ({ record }) => recordText('rating', record),
    }),
  ]);
}

function mountHouse(root: Document, store: TornadoStore): Disposer {
  const trials = everyStep(GUST_RANGE).map((gustKmh) => ({ gustKmh }));
  return mountRangeWidget(chapterElement(root, 'house'), rehearsing(store, trials), {
    control: 'gust',
    range: GUST_RANGE,
    select: ({ gustKmh }) => [gustKmh] as const,
    value: ([gustKmh]) => gustKmh,
    format: ([gustKmh]) => gustText(gustKmh),
    set: (state, gustKmh) => state.setGust(gustKmh),
    readouts: {
      gustStep: ([gustKmh]) => stepText(gustKmh),
      gustSeen: ([gustKmh]) => damageText(gustKmh),
      gustPush: ([gustKmh]) => pushText(gustKmh),
    },
  });
}

function mountEnd(root: Document, store: TornadoStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'end'), rehearsing(store, dayIn('end', store)), {
    endWidth: (state) => shownWidth(inChapter('end', state)),
    endWind: (state) => shownWind(inChapter('end', state)),
  });
}

function mountLegend(chapter: HTMLElement, store: TornadoStore): Disposer {
  const rows = queryAll(chapter, LEGEND_ROWS);
  return watch(
    store,
    ({ signal }) => signal,
    (signal) =>
      rows.forEach((row) => {
        const isOff = row.dataset.signal !== signal;
        row.toggleAttribute(OFF, isOff);
        setAttributes(row, { 'aria-hidden': isOff ? 'true' : undefined });
      }),
  );
}

function mountRadar(root: Document, store: TornadoStore): Disposer {
  const chapter = chapterElement(root, 'radar');
  const trials = everyStep(RADAR_RANGE).map((radarKm) => ({ radarKm }));
  return disposeAll([
    mountRangeWidget(chapter, rehearsing(store, trials), {
      control: 'distance',
      range: RADAR_RANGE,
      select: ({ radarKm }) => [radarKm] as const,
      value: ([radarKm]) => radarKm,
      format: ([radarKm]) => distanceText(radarKm),
      set: (state, radarKm) => state.setRadarKm(radarKm),
      readouts: {
        radarHeight: ([radarKm]) => beamHeightText(beamAt(radarKm)),
        radarWidth: ([radarKm]) => beamWidthText(beamAt(radarKm)),
        radarSight: ([radarKm]) => sightText(beamAt(radarKm)),
      },
    }),
    mountLegend(chapter, store),
  ]);
}

export function mountTornadoUi(root: Document, store: TornadoStore): Disposer {
  const chapters = [
    mountStorm,
    mountSpin,
    mountFunnel,
    mountInside,
    mountHouse,
    mountEnd,
    mountRadar,
  ];
  return disposeAll([
    ...chapters.map((mount) => mount(root, store)),
    mountRadarSwitch(root, store),
  ]);
}
