import { requireElement } from '@core/ui/dom';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { watch } from '@core/ui/subscribe';
import type { FlightReading } from '../ids';
import { EARLY_TILT_RANGE, liveReading } from '../state';
import type { AirTaxiStore, AirTaxiStoreState } from '../state';
import { THEME } from '../theme';
import { chapterElement } from './chapters';
import {
  formatEarlyTilt,
  formatKmh,
  formatPercent,
  formatPercentOfWeight,
  formatRpm,
} from './format';
import { heaviestPropeller, propellersCarry, pushSplit, tipSpeedKmh, workingRpm } from './reading';
import type { PropellerLoad } from './reading';
import { heightText, rpmText, speedText, tiltText, wingShareText } from './readouts';

const FULLY_HELD_FROM = 0.995;
const TONE_PROPERTY = '--tone';
const NO_TONE = '';

function flight(state: AirTaxiStoreState): FlightReading {
  return liveReading(state);
}

export function heldUpTone({ forces }: FlightReading): string {
  return forces.heldUp < FULLY_HELD_FROM ? THEME.shortfall : NO_TONE;
}

function showTone(element: HTMLElement, tone: string): void {
  if (tone) element.style.setProperty(TONE_PROPERTY, tone);
  else element.style.removeProperty(TONE_PROPERTY);
}

function mountHover(root: Document, store: AirTaxiStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'hover'), store, {
    hoverRpm: (state) => rpmText(flight(state)),
    hoverHeight: (state) => heightText(flight(state)),
  });
}

function mountTilt(root: Document, store: AirTaxiStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'tilt'), store, {
    tiltAngle: (state) => tiltText(flight(state)),
    tiltUp: (state) => formatPercent(pushSplit(flight(state)).up),
    tiltForward: (state) => formatPercent(pushSplit(flight(state)).forward),
  });
}

function mountEarlyTilt(chapter: HTMLElement, store: AirTaxiStore): Disposer {
  return mountRangeWidget(chapter, store, {
    control: 'earlyTilt',
    range: EARLY_TILT_RANGE,
    select: (state) => [state.earlyTilt] as const,
    value: ([degrees]) => degrees,
    format: ([degrees]) => formatEarlyTilt(degrees),
    set: (state, degrees) => state.setEarlyTilt(degrees),
  });
}

function mountHandover(root: Document, store: AirTaxiStore): Disposer {
  const chapter = chapterElement(root, 'handover');
  const heldUp = requireElement(chapter, '[data-readout="heldUp"]');
  return disposeAll([
    mountEarlyTilt(chapter, store),
    mountLiveReadouts(chapter, store, {
      heldUp: (state) => formatPercentOfWeight(flight(state).forces.heldUp),
      handoverWing: (state) => wingShareText(flight(state)),
      handoverProps: (state) => formatPercent(flight(state).forces.propUp),
    }),
    watch(
      store,
      (state) => heldUpTone(flight(state)),
      (tone) => showTone(heldUp, tone),
    ),
  ]);
}

function mountWing(root: Document, store: AirTaxiStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'wing'), store, {
    wingRpm: (state) => rpmText(flight(state)),
    wingTip: (state) => formatKmh(tipSpeedKmh(workingRpm(flight(state)))),
  });
}

function mountBack(root: Document, store: AirTaxiStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'back'), store, {
    backSpeed: (state) => speedText(flight(state)),
    backWing: (state) => wingShareText(flight(state)),
  });
}

function heaviest(state: AirTaxiStoreState): PropellerLoad {
  const reading = flight(state);
  return heaviestPropeller(reading, propellersCarry(reading, state.phase));
}

function mountFailure(root: Document, store: AirTaxiStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'failure'), store, {
    failHeaviest: (state) => formatPercentOfWeight(heaviest(state).load),
    failRpm: (state) => formatRpm(heaviest(state).rpm),
  });
}

export function mountAirTaxiUi(root: Document, store: AirTaxiStore): Disposer {
  return disposeAll(
    [mountHover, mountTilt, mountHandover, mountWing, mountBack, mountFailure].map((mount) =>
      mount(root, store),
    ),
  );
}
