import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import { TRADE_RANGE } from '../model/wind';
import { liveOcean, sliderWind } from '../state';
import type { ElNinoStore, ElNinoStoreState } from '../state';
import { mountEnsoGraph } from './ensoGraph';
import {
  formatLevel,
  formatDepth,
  formatPlace,
  formatPush,
  formatWarmEdge,
  formatWater,
  formatWind,
} from './format';
import { layerText, surfaceText } from './readouts';

function westernLead(difference: number): number {
  return Math.max(0, difference);
}

function windOf(state: ElNinoStoreState) {
  const { tradeMs, tiltM, levelTiltCm } = liveOcean(state);
  return [sliderWind(state), tradeMs, westernLead(tiltM), westernLead(levelTiltCm)] as const;
}

function mountTilt(root: Document, store: ElNinoStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'tilt'), store, {
    control: 'wind',
    range: TRADE_RANGE,
    select: windOf,
    value: ([slider]) => slider,
    format: ([, tradeMs]) => formatWind(tradeMs),
    set: (state, metresPerSecond) => state.setWind(metresPerSecond),
    readouts: {
      windTilt: ([, , tiltM]) => formatDepth(tiltM),
      windLevel: ([, , , levelTiltCm]) => formatLevel(levelTiltCm),
    },
  });
}

function mountCold(root: Document, store: ElNinoStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'cold'), store, {
    coldDepth: layerText,
    coldBelow: (state) => formatWater(liveOcean(state).risingC),
  });
}

function mountWave(root: Document, store: ElNinoStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'wave'), store, {
    wavePush: (state) => formatPush(liveOcean(state).deepeningM),
  });
}

function mountLoop(root: Document, store: ElNinoStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'loop'), store, {
    loopWind: (state) => formatWind(liveOcean(state).tradeMs),
    loopLayer: layerText,
    loopSurface: surfaceText,
    loopEdge: (state) => formatWarmEdge(liveOcean(state).warmEdgeShiftKm),
  });
}

function mountStorms(root: Document, store: ElNinoStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'storms'), store, {
    placeEffect: ({ place }) => formatPlace('placeEffect', place),
    placeWhen: ({ place }) => formatPlace('placeWhen', place),
  });
}

function mountEnding(root: Document, store: ElNinoStore): Disposer {
  const chapter = chapterElement(root, 'ending');
  return disposeAll([
    mountLiveReadouts(chapter, store, { endSurface: surfaceText, endLayer: layerText }),
    mountEnsoGraph(chapter, store),
  ]);
}

export function mountElNinoUi(root: Document, store: ElNinoStore): Disposer {
  return disposeAll(
    [mountTilt, mountCold, mountWave, mountLoop, mountStorms, mountEnding].map((mount) =>
      mount(root, store),
    ),
  );
}
