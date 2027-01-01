import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { queryAll, setAttributes } from '@core/ui/dom';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import type { NumericRange } from '@core/ui/range';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import { watch } from '@core/ui/subscribe';
import { RECORD_IDS } from '../ids';
import { GUST_RANGE } from '../model/damage';
import { SPREAD_RANGE } from '../model/funnel';
import { RADAR_RANGE, beamAt } from '../model/radar';
import { DAY_CONE } from '../model/tornado';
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
import { everyPicture } from './pictures';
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

function rehearsingAll(store: TornadoStore): TornadoStore {
  return { ...store, rehearse: () => [...everyPicture(store)] };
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

function mountFunnel(root: Document, store: TornadoStore): Disposer {
  const trials = everyStep(SPREAD_RANGE).map((spreadC) => ({ spreadC }));
  return mountRangeWidget(chapterElement(root, 'funnel'), rehearsing(store, trials), {
    control: 'spread',
    range: SPREAD_RANGE,
    select: ({ spreadC }) => [spreadC] as const,
    value: ([spreadC]) => spreadC,
    format: ([spreadC]) => spreadText(spreadC),
    set: (state, spreadC) => state.setSpread(spreadC),
    readouts: {
      spreadBase: ([spreadC]) => baseText(spreadC),
      spreadFunnel: ([spreadC]) => tipText(spreadC),
      spreadWind: () => sameWindText(DAY_CONE.windMs),
    },
  });
}

function mountInside(root: Document, store: TornadoStore): Disposer {
  const chapter = chapterElement(root, 'inside');
  const swirls = everyStep(SWIRL_RANGE).map((swirl) => ({ swirl }));
  const records = RECORD_IDS.map((record) => ({ record }));
  return disposeAll([
    mountRangeWidget(chapter, rehearsing(store, swirls), {
      control: 'swirl',
      range: SWIRL_RANGE,
      select: ({ swirl }) => [swirl] as const,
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
  return mountLiveReadouts(chapterElement(root, 'end'), rehearsingAll(store), {
    endWidth: shownWidth,
    endWind: shownWind,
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
  return disposeAll(
    [mountStorm, mountSpin, mountFunnel, mountInside, mountHouse, mountEnd, mountRadar].map(
      (mount) => mount(root, store),
    ),
  );
}
