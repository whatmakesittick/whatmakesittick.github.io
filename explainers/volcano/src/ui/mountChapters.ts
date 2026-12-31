import { t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import { dayText } from '../dates';
import { VOLCANO_IDS, WIND_IDS } from '../ids';
import {
  DAY_RANGE,
  DEPTH_RANGE,
  FORECAST_RANGE,
  LAUNCH_RANGE,
  PIECE_RANGE,
  depthOf,
  frothAtDepth,
  minutesOfDay,
  pieceAt,
  rimLiftCm,
  sliderOf,
  tiltAt,
} from '../model';
import type { Forecast } from '../model';
import {
  dayNow,
  launchNow,
  launchSlider,
  liveForecast,
  liveMinutes,
  sliderDay,
  southFountainM,
  toldSpeed,
} from '../state';
import type { Change, VolcanoStore, VolcanoStoreState } from '../state';
import { dateTimeText } from '../timeline';
import {
  airText,
  bubblesText,
  dayOutput,
  densityText,
  depthText,
  fallsText,
  frothText,
  heightText,
  landsText,
  launchText,
  pieceText,
  pressureText,
  rimText,
  sizeText,
  tiltOfText,
  tiltText,
  towersText,
} from './format';
import { WHOLE_STEPS, letThumbGlide } from './glidingRange';
import { mountTiltGraph } from './tiltGraph';

type Trials = readonly Change[];

const COLUMN_READOUTS = {
  columnHeight: 'height',
  columnMagma: 'magma',
  columnWater: 'water',
  columnAmount: 'amount',
} as const;

function everyStep({ min, max }: { readonly min: number; readonly max: number }): number[] {
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}

const EVERY_DEPTH: Trials = everyStep(DEPTH_RANGE).map((slider) => ({ depthM: depthOf(slider) }));
const EVERY_LAUNCH: Trials = everyStep(LAUNCH_RANGE).map((launchMs) => ({ launchMs }));
const EVERY_PIECE: Trials = WIND_IDS.flatMap((wind) =>
  everyStep(PIECE_RANGE).map((piece) => ({ wind, piece })),
);
const EVERY_VOLCANO: Trials = VOLCANO_IDS.map((volcano) => ({ volcano }));

function rehearsing(
  store: VolcanoStore,
  trials: Trials,
  clockToo: Change | null = null,
): VolcanoStore {
  const rehearse = (preset?: string): VolcanoStoreState[] => [
    ...trials.map((trial) => ({ ...store.getState(), ...trial })),
    ...(clockToo ? store.rehearse(preset).map((moment) => ({ ...moment, ...clockToo })) : []),
  ];
  return { ...store, rehearse };
}

function mountReservoir(root: Document, store: VolcanoStore): Disposer {
  const chapter = chapterElement(root, 'reservoir');
  return disposeAll([
    mountRangeWidget(chapter, store, {
      control: 'day',
      range: DAY_RANGE,
      select: (state) => [liveMinutes(state)] as const,
      value: ([minutes]) => dayNow(minutes),
      format: ([minutes]) => dayOutput(minutes),
      set: (state, day) => state.setDay(Math.round(day)),
      readouts: {
        dayTilt: ([minutes]) => tiltText(tiltAt(minutes)),
        dayRim: ([minutes]) => rimText(rimLiftCm(tiltAt(minutes))),
      },
    }),
    letThumbGlide(chapter, 'day', WHOLE_STEPS),
  ]);
}

function mountGas(root: Document, store: VolcanoStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'gas'), rehearsing(store, EVERY_DEPTH), {
    control: 'depth',
    range: DEPTH_RANGE,
    select: ({ depthM }) => [depthM] as const,
    value: ([depthM]) => Math.round(sliderOf(depthM)),
    format: ([depthM]) => depthText(depthM),
    set: (state, slider) => state.setDepth(slider),
    readouts: {
      depthPressure: ([depthM]) => pressureText(frothAtDepth(depthM)),
      depthBubbles: ([depthM]) => bubblesText(frothAtDepth(depthM)),
      depthDensity: ([depthM]) => densityText(frothAtDepth(depthM)),
      depthState: ([depthM]) => frothText(frothAtDepth(depthM)),
    },
  });
}

function mountHeight(root: Document, store: VolcanoStore): Disposer {
  const chapter = chapterElement(root, 'height');
  const rehearsed = rehearsing(store, EVERY_LAUNCH, { launchMs: null });
  return disposeAll([
    mountRangeWidget(chapter, rehearsed, {
      control: 'launch',
      range: LAUNCH_RANGE,
      select: (state) => [launchNow(state), toldSpeed(state), southFountainM(state)] as const,
      value: ([speed]) => launchSlider(speed),
      format: ([, speed, height]) => launchText(speed, height),
      set: (state, speed) => state.setLaunch(speed),
      readouts: {
        launchHeight: ([, , height]) => heightText(height),
        launchTowers: ([, , height]) => towersText(height),
        launchAir: ([, speed, height]) => airText(speed, height),
      },
    }),
    letThumbGlide(chapter, 'launch'),
  ]);
}

function mountFallout(root: Document, store: VolcanoStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'fallout'), rehearsing(store, EVERY_PIECE), {
    control: 'piece',
    range: PIECE_RANGE,
    select: ({ piece, wind }) => [piece, wind] as const,
    value: ([piece]) => piece,
    format: ([piece, wind]) => pieceText(pieceAt(piece, wind)),
    set: (state, step) => state.setPiece(step),
    readouts: {
      pieceSize: ([piece, wind]) => sizeText(pieceAt(piece, wind)),
      pieceLands: ([piece, wind]) => landsText(pieceAt(piece, wind)),
      pieceFalls: ([piece, wind]) => fallsText(pieceAt(piece, wind)),
    },
  });
}

function windowText(forecast: Forecast | null): string {
  if (!forecast) return t('units.tooEarly');
  const [from, to] = [forecast.from, forecast.to].map((day) => dayText(minutesOfDay(day)));
  return t('units.window', { from, to });
}

function mountForecast(root: Document, store: VolcanoStore): Disposer {
  const chapter = chapterElement(root, 'forecast');
  return disposeAll([
    mountRangeWidget(chapter, store, {
      control: 'forecast',
      range: FORECAST_RANGE,
      select: (state) => [liveMinutes(state)] as const,
      value: ([minutes]) => sliderDay(minutes),
      format: ([minutes]) => dayOutput(minutes),
      set: (state, day) => state.setDay(Math.round(day)),
      readouts: {
        forecastTilt: ([minutes]) => tiltOfText(tiltAt(Math.min(minutes, 0))),
        forecastWindow: (_, state) => windowText(liveForecast(state)),
        forecastReal: (_, state) =>
          liveForecast(state)?.started ? dateTimeText(0) : t('units.realLater'),
      },
    }),
    letThumbGlide(chapter, 'forecast', WHOLE_STEPS),
    mountTiltGraph(chapter, store),
  ]);
}

function mountOthers(root: Document, store: VolcanoStore): Disposer {
  const readouts = Object.entries(COLUMN_READOUTS).map(([id, row]) => [
    id,
    ({ volcano }: VolcanoStoreState) => t(`units.column.${row}.${volcano}`),
  ]);
  return mountLiveReadouts(
    chapterElement(root, 'others'),
    rehearsing(store, EVERY_VOLCANO),
    Object.fromEntries(readouts) as Readonly<Record<string, (state: VolcanoStoreState) => string>>,
  );
}

export function mountVolcanoUi(root: Document, store: VolcanoStore): Disposer {
  return disposeAll(
    [mountReservoir, mountGas, mountHeight, mountFallout, mountForecast, mountOthers].map((mount) =>
      mount(root, store),
    ),
  );
}
