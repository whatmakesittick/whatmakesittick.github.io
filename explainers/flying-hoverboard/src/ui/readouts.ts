import type { Readout } from '@core/explainer';
import { clamp } from '@core/math';
import { liveReading } from '../state';
import type { HoverboardStoreState } from '../state';
import { THEME } from '../theme';
import {
  formatBattery,
  formatKmh,
  formatMetres,
  formatPower,
  formatThrust,
  formatTilt,
} from './format';

function thrustShare(state: HoverboardStoreState): number {
  const { thrustN, maxThrustN } = liveReading(state).flight;
  return clamp(thrustN / maxThrustN, 0, 1);
}

function batteryShare(state: HoverboardStoreState): number {
  return clamp(liveReading(state).battery.share, 0, 1);
}

export const HOVERBOARD_READOUTS: readonly Readout<HoverboardStoreState>[] = [
  {
    id: 'thrust',
    labelKey: 'readouts.thrust',
    numeric: true,
    value: (state) => {
      const { thrustN, maxThrustN } = liveReading(state).flight;
      return formatThrust(thrustN, maxThrustN);
    },
    meter: { share: thrustShare, fill: THEME.thrust },
  },
  {
    id: 'power',
    labelKey: 'readouts.power',
    numeric: true,
    value: (state) => formatPower(liveReading(state).flight.powerW),
  },
  {
    id: 'battery',
    labelKey: 'readouts.battery',
    numeric: true,
    value: (state) => {
      const { share, hoverMinutesLeft } = liveReading(state).battery;
      return formatBattery(share, hoverMinutesLeft);
    },
    meter: { share: batteryShare, fill: THEME.hover },
  },
  {
    id: 'tilt',
    labelKey: 'readouts.tilt',
    numeric: true,
    value: (state) => formatTilt(liveReading(state).flight.tilt),
  },
  {
    id: 'height',
    labelKey: 'readouts.height',
    numeric: true,
    value: (state) => formatMetres(liveReading(state).flight.height),
  },
  {
    id: 'speed',
    labelKey: 'readouts.speed',
    numeric: true,
    value: (state) => formatKmh(liveReading(state).flight.speed),
  },
];
