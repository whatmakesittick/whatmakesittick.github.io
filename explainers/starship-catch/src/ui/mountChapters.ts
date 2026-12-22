import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import {
  G,
  boosterDecelAt,
  boosterTime,
  loadPerPointMn,
  loadPerPointT,
  phaseAt,
  thrustMn,
  thrustToWeight,
  whales,
} from '../model';
import { CATCH_MASS_RANGE, liveReading } from '../state';
import type { StarshipCatchStore } from '../state';
import {
  formatGees,
  formatLoadForce,
  formatThrust,
  formatTimesWeight,
  formatTonnes,
  formatWhales,
} from './format';
import { heightText, speedText } from './readouts';

const NO_BRAKING = 0;

export function fallBraking(phase: number): number {
  if (phaseAt(phase) !== 'fall') return NO_BRAKING;
  return boosterDecelAt(boosterTime(phase)) / G;
}

function mountFall(root: Document, store: StarshipCatchStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'fall'), store, {
    fallHeight: (state) => heightText(liveReading(state)),
    fallSpeed: (state) => speedText(liveReading(state)),
    fallBraking: ({ phase }) => formatGees(fallBraking(phase)),
  });
}

function mountBurn(root: Document, store: StarshipCatchStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'burn'), store, {
    burnThrust: ({ burnEngines }) => formatThrust(thrustMn(Number(burnEngines))),
    burnRatio: ({ burnEngines }) => formatTimesWeight(thrustToWeight(Number(burnEngines))),
  });
}

function mountWeight(root: Document, store: StarshipCatchStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'weight'), store, {
    control: 'catchMass',
    range: CATCH_MASS_RANGE,
    select: (state) => [state.catchMassT] as const,
    value: ([tonnes]) => tonnes,
    format: ([tonnes]) => formatTonnes(tonnes),
    set: (state, tonnes) => state.setCatchMassT(tonnes),
    readouts: {
      loadEach: ([tonnes]) => formatTonnes(loadPerPointT(tonnes)),
      loadForce: ([tonnes]) => formatLoadForce(loadPerPointMn(tonnes)),
      loadWhales: ([tonnes]) => formatWhales(whales(tonnes)),
    },
  });
}

export function mountStarshipCatchUi(root: Document, store: StarshipCatchStore): Disposer {
  return disposeAll([mountFall(root, store), mountBurn(root, store), mountWeight(root, store)]);
}
