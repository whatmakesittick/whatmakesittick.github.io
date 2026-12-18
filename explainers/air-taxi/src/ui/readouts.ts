import type { Readout } from '@core/explainer';
import type { FlightReading } from '../ids';
import { liveReading } from '../state';
import type { AirTaxiStoreState } from '../state';
import { THEME } from '../theme';
import {
  formatKmh,
  formatMetres,
  formatPercent,
  formatRpm,
  formatRpmOfFour,
  formatTilt,
} from './format';
import { hasStopped, workingRpm } from './reading';

type ReadoutState = AirTaxiStoreState;

export function speedText({ kmh }: FlightReading): string {
  return formatKmh(kmh);
}

export function tiltText({ tiltEffective }: FlightReading): string {
  return formatTilt(tiltEffective);
}

export function rpmText(reading: FlightReading): string {
  const rpm = workingRpm(reading);
  return hasStopped(reading) ? formatRpmOfFour(rpm) : formatRpm(rpm);
}

export function heightText({ height }: FlightReading): string {
  return formatMetres(height);
}

export function wingShareText({ wingShare }: FlightReading): string {
  return formatPercent(wingShare);
}

function flight(state: ReadoutState): FlightReading {
  return liveReading(state);
}

export const AIR_TAXI_READOUTS: readonly Readout<ReadoutState>[] = [
  {
    id: 'speed',
    labelKey: 'readouts.speed',
    numeric: true,
    value: (state) => speedText(flight(state)),
  },
  {
    id: 'tilt',
    labelKey: 'readouts.tilt',
    numeric: true,
    value: (state) => tiltText(flight(state)),
  },
  {
    id: 'rpm',
    labelKey: 'readouts.rpm',
    numeric: true,
    value: (state) => rpmText(flight(state)),
  },
  {
    id: 'height',
    labelKey: 'readouts.height',
    numeric: true,
    value: (state) => heightText(flight(state)),
  },
  {
    id: 'wingShare',
    labelKey: 'readouts.wingShare',
    numeric: true,
    value: (state) => wingShareText(flight(state)),
    meter: { share: (state) => flight(state).wingShare, fill: THEME.wingLift },
  },
];
