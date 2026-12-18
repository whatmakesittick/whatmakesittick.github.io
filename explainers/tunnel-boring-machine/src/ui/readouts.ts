import type { Readout } from '@core/explainer';
import { clamp } from '@core/math';
import { t } from '@core/i18n';
import type { FaceState, RunReading } from '../ids';
import { FACE_CHECK, MAX_THRUST_MN, RING } from '../model';
import { liveReading } from '../state';
import type { LiveSource, TunnelStoreState } from '../state';
import { THEME } from '../theme';
import {
  formatBar,
  formatLength,
  formatMeganewtons,
  formatMetresPerDay,
  formatMmPerMin,
  formatPushed,
  formatRingsSince,
  formatSegments,
} from './format';

type ReadoutState = TunnelStoreState;

const STOPPED = 0;
const DRAINED_FROM_S = FACE_CHECK.stop[0];
const ALERT_STATES: readonly FaceState[] = ['low', 'high'];
const PUMPED_DOWN_KPA = 5;

export function distanceText(distance: number): string {
  if (distance >= 0) return formatLength(distance);
  return t('readouts.inShaft', { value: formatLength(-distance) });
}

export function placedSegments({ segments }: RunReading): number {
  return segments.filter((pose) => pose.state === 'placed').length;
}

function ringText(run: RunReading): string {
  if (run.phase === 'push') return formatPushed(Math.min(run.travel, RING.width));
  if (run.phase === 'build') return formatSegments(placedSegments(run));
  return formatRingsSince(run.ringsBuilt);
}

export function faceText(source: LiveSource): string {
  const { pressure } = liveReading(source);
  if (pressure.state === 'open') return t('readouts.faceOpen');
  if (source.phase >= DRAINED_FROM_S) return t('readouts.drained');
  return formatBar(pressure.faceKpa);
}

export function waterText({ pressure }: RunReading): string {
  if (pressure.waterKpa < PUMPED_DOWN_KPA) return t('readouts.pumpedDown');
  return formatBar(pressure.waterKpa);
}

export function advanceText({ advance, pace, overhaul }: RunReading): string {
  if (overhaul) return t('readouts.overhaul');
  if (advance === null && pace !== null) return formatMetresPerDay(pace);
  if (advance === null || advance <= STOPPED) return t('readouts.stopped');
  return formatMmPerMin(advance);
}

export function windowText(state: FaceState): string {
  return t(`readouts.window.${state}`);
}

function faceTone(state: ReadoutState): string {
  return ALERT_STATES.includes(liveReading(state).pressure.state) ? THEME.alert : THEME.text;
}

function thrustShare(state: ReadoutState): number {
  return clamp(liveReading(state).thrust.totalMn / MAX_THRUST_MN, 0, 1);
}

export const TUNNEL_READOUTS: readonly Readout<ReadoutState>[] = [
  {
    id: 'distance',
    labelKey: 'readouts.distance',
    numeric: true,
    value: (state) => distanceText(liveReading(state).distance),
  },
  {
    id: 'ring',
    labelKey: 'readouts.ring',
    numeric: true,
    value: (state) => ringText(liveReading(state)),
  },
  {
    id: 'facePressure',
    labelKey: 'readouts.facePressure',
    numeric: true,
    value: faceText,
    tone: faceTone,
  },
  {
    id: 'waterPressure',
    labelKey: 'readouts.waterPressure',
    numeric: true,
    value: (state) => waterText(liveReading(state)),
  },
  {
    id: 'thrust',
    labelKey: 'readouts.thrust',
    numeric: true,
    value: (state) => formatMeganewtons(liveReading(state).thrust.totalMn),
    meter: { share: thrustShare, fill: THEME.jackForce },
  },
  {
    id: 'advance',
    labelKey: 'readouts.advance',
    numeric: true,
    value: (state) => advanceText(liveReading(state)),
  },
];
