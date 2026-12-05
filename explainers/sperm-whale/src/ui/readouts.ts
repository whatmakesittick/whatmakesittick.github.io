import type { Readout } from '@core/explainer';
import { clamp } from '@core/math';
import { t } from '@core/i18n';
import { diveAt } from '../model/dive';
import { airShare, pressureAtm } from '../model/physics';
import type { WhaleStoreState } from '../state';
import { THEME } from '../theme';
import { formatAirShare, formatAtm, formatDiveTime, formatMeters } from './format';

export const DEPTH_METER_MAX_M = 850;
export const PRESSURE_METER_RANGE_ATM = 85;

const reading = (state: WhaleStoreState) => diveAt(state.phase);

export const WHALE_READOUTS: readonly Readout<WhaleStoreState>[] = [
  {
    id: 'depth',
    labelKey: 'readouts.depth',
    numeric: true,
    value: (state) => formatMeters(reading(state).depthM),
    meter: {
      share: (state) => clamp(reading(state).depthM / DEPTH_METER_MAX_M, 0, 1),
      fill: THEME.descend,
    },
  },
  {
    id: 'pressure',
    labelKey: 'readouts.pressure',
    numeric: true,
    value: (state) => formatAtm(pressureAtm(reading(state).depthM)),
    meter: {
      share: (state) =>
        clamp((pressureAtm(reading(state).depthM) - 1) / PRESSURE_METER_RANGE_ATM, 0, 1),
      fill: THEME.hunt,
    },
  },
  {
    id: 'air',
    labelKey: 'readouts.air',
    numeric: true,
    value: (state) => formatAirShare(airShare(reading(state).depthM)),
  },
  {
    id: 'diveTime',
    labelKey: 'readouts.diveTime',
    numeric: true,
    value: (state) => formatDiveTime(reading(state).diveSeconds),
  },
  {
    id: 'sound',
    labelKey: 'readouts.sound',
    numeric: false,
    value: (state) => t(`soundStates.${reading(state).sound}`),
  },
];
