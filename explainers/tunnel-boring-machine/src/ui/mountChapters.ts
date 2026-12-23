import { t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import type { RunReading, ThrustReading } from '../ids';
import {
  ADVANCE_MM_PER_MIN,
  BUILD_MINUTES,
  CUT_DIAMETER_M,
  SUPPORT_SHARE_RANGE,
  depthBelowSurface,
  rimSpeedKmh,
  ringCycleMinutes,
  supportKpa,
  toTonnes,
} from '../model';
import { liveReading } from '../state';
import type { TunnelStore, TunnelStoreState } from '../state';
import {
  formatBar,
  formatKmh,
  formatMeganewtons,
  formatMeganewtonsFine,
  formatMetres,
  formatMinutes,
  formatRingsSince,
  formatRpm,
  formatSegments,
  formatTonnes,
} from './format';
import {
  advanceText,
  distanceText,
  faceText,
  placedSegments,
  waterText,
  windowText,
} from './readouts';

type SupportSelection = readonly [share: number, run: RunReading];

export function cycleAdvance(advance: number | null): number {
  return advance !== null && advance > 0 ? advance : ADVANCE_MM_PER_MIN;
}

function depthText(run: RunReading): string {
  return formatMetres(depthBelowSurface(run.distance));
}

function thrustOf(state: TunnelStoreState): ThrustReading {
  return liveReading(state).thrust;
}

function mountCutterhead(root: Document, store: TunnelStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'cutterhead'), store, {
    headSpeed: (state) => formatRpm(liveReading(state).headRpm),
    rimSpeed: (state) => formatKmh(rimSpeedKmh(liveReading(state).headRpm, CUT_DIAMETER_M)),
  });
}

function settingText(share: number, { pressure }: RunReading): string {
  if (pressure.state === 'open') return t('readouts.faceOpen');
  if (pressure.state === 'released') return formatBar(pressure.faceKpa);
  return formatBar(supportKpa(pressure, share));
}

function mountPressure(root: Document, store: TunnelStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'pressure'), store, {
    control: 'support',
    range: SUPPORT_SHARE_RANGE,
    select: (state): SupportSelection => [state.supportShare, liveReading(state)],
    value: ([share]) => share,
    format: ([share, run]) => settingText(share, run),
    set: (state, share) => state.setSupportShare(share),
    readouts: {
      pressureWater: ([, run]) => waterText(run),
      pressureFace: (_, state) => faceText(state),
      pressureState: ([, run]) => windowText(run.pressure.state),
      pressureDepth: ([, run]) => depthText(run),
    },
  });
}

function mountPush(root: Document, store: TunnelStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'push'), store, {
    pushFace: (state) => formatMeganewtons(thrustOf(state).faceMn),
    pushFriction: (state) => formatMeganewtons(thrustOf(state).frictionMn),
    pushCutting: (state) => formatMeganewtons(thrustOf(state).cuttingMn),
    pushTotal: (state) => formatMeganewtons(thrustOf(state).totalMn),
    pushTonnes: (state) => formatTonnes(toTonnes(thrustOf(state).totalMn)),
  });
}

function mountRing(root: Document, store: TunnelStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'ring'), store, {
    ringPieces: (state) => formatSegments(placedSegments(liveReading(state))),
    ringCycle: (state) =>
      formatMinutes(ringCycleMinutes(cycleAdvance(liveReading(state).advance), BUILD_MINUTES)),
  });
}

function mountTail(root: Document, store: TunnelStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'tail'), store, {
    tailRings: (state) => formatRingsSince(liveReading(state).ringsBuilt),
    tailDepth: (state) => depthText(liveReading(state)),
    tailPace: (state) => advanceText(liveReading(state)),
  });
}

function mountBreakthrough(root: Document, store: TunnelStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'breakthrough'), store, {
    throughDistance: (state) => distanceText(liveReading(state).distance),
    throughSpeed: (state) => advanceText(liveReading(state)),
    throughThrust: (state) => formatMeganewtonsFine(thrustOf(state).totalMn),
  });
}

export function mountTunnelUi(root: Document, store: TunnelStore): Disposer {
  return disposeAll([
    mountCutterhead(root, store),
    mountPressure(root, store),
    mountPush(root, store),
    mountRing(root, store),
    mountTail(root, store),
    mountBreakthrough(root, store),
  ]);
}
