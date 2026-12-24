import type { Readout } from '@core/explainer';
import { t } from '@core/i18n';
import { clamp } from '@core/math';
import { LOOP_LIMIT_KW } from '../model/loops';
import { liveRun } from '../state';
import type { StationStoreState } from '../state';
import { THEME } from '../theme';
import {
  formatClock,
  formatDegrees,
  formatKilowatts,
  formatLight,
  formatPossible,
  roundPower,
} from './format';

type ReadoutState = Pick<StationStoreState, 'phase' | 'radiatorTemperature' | 'turning'>;

export const NEUTRAL_TONE = 'var(--text)';
export const WARNING_TONE = THEME.phase.trip;

const LOOPS = 2;
const METER_FULL_KW = LOOPS * LOOP_LIMIT_KW;
const UNSEEN_GAP_KW = 1;
const ALL_EQUIPMENT = 0.99;

function possibleHeat(state: ReadoutState): number {
  return LOOPS * roundPower(liveRun(state).wings.port.net);
}

export function heatInText(state: ReadoutState): string {
  return formatKilowatts(liveRun(state).loops.heatIn);
}

export function heatOutText(state: ReadoutState): string {
  return formatKilowatts(liveRun(state).loops.heatOut);
}

export function loopAText(state: ReadoutState): string {
  return formatKilowatts(liveRun(state).loops.starboard.load);
}

function gaugeHeatOut(state: ReadoutState): string {
  if (state.radiatorTemperature !== null) return formatPossible(possibleHeat(state));
  return heatOutText(state);
}

function heatOutTone(state: ReadoutState): string {
  if (state.radiatorTemperature !== null) return NEUTRAL_TONE;
  const { heatIn, heatOut } = liveRun(state).loops;
  return heatIn - heatOut > UNSEEN_GAP_KW ? WARNING_TONE : NEUTRAL_TONE;
}

function heatOutShare(state: ReadoutState): number {
  const shown =
    state.radiatorTemperature !== null ? possibleHeat(state) : liveRun(state).loops.heatOut;
  return clamp(shown / METER_FULL_KW, 0, 1);
}

function radiatorText(state: ReadoutState): string {
  const { loops, wings } = liveRun(state);
  const stands = state.radiatorTemperature === null && loops.port.flow === 0;
  return stands ? t('units.noFlow') : formatDegrees(wings.port.temperature);
}

function equipmentText(state: ReadoutState): string {
  return t(liveRun(state).loops.equipment < ALL_EQUIPMENT ? 'units.offSome' : 'units.offNone');
}

export const STATION_READOUTS: readonly Readout<StationStoreState>[] = [
  {
    id: 'clock',
    labelKey: 'readouts.clock',
    numeric: true,
    value: (state) => formatClock(liveRun(state).clock),
  },
  {
    id: 'light',
    labelKey: 'readouts.light',
    numeric: true,
    value: (state) => formatLight(liveRun(state).orbit),
  },
  { id: 'heatIn', labelKey: 'readouts.heatIn', numeric: true, value: heatInText },
  {
    id: 'heatOut',
    labelKey: 'readouts.heatOut',
    numeric: true,
    value: gaugeHeatOut,
    tone: heatOutTone,
    meter: { share: heatOutShare, fill: THEME.warm },
  },
  { id: 'radiator', labelKey: 'readouts.radiator', numeric: true, value: radiatorText },
  { id: 'equipment', labelKey: 'readouts.equipment', numeric: false, value: equipmentText },
];
