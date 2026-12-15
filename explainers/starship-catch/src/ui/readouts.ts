import type { Readout } from '@core/explainer';
import { t } from '@core/i18n';
import type { RunReading } from '../ids';
import { toKmh } from '../model';
import { liveReading } from '../state';
import type { StarshipCatchStoreState } from '../state';
import { THEME } from '../theme';
import {
  formatEngines,
  formatHeight,
  formatHoursMinutes,
  formatKmh,
  formatSeconds,
  formatTonnes,
  formatTonnesRange,
} from './format';

const NO_LOAD_T = 0;

type ReadoutState = StarshipCatchStoreState;

export function heightText(run: RunReading): string {
  return run.inOrbit ? t('readouts.inOrbit') : formatHeight(run.vehicle.heightAboveArms);
}

export function speedText(run: RunReading): string {
  return run.inOrbit ? t('readouts.inOrbit') : formatKmh(toKmh(run.vehicle.speed));
}

export function enginesText({ vehicle }: RunReading): string {
  return formatEngines(vehicle.id, vehicle.enginesLit);
}

export function toCatchText({ inOrbit, vehicle }: RunReading): string {
  if (inOrbit) return formatHoursMinutes(vehicle.timeToCatch);
  if (vehicle.caught) return t('readouts.caught');
  return formatSeconds(vehicle.timeToCatch);
}

export function loadText({ load }: RunReading): string {
  if (load.highT <= NO_LOAD_T) return formatTonnes(NO_LOAD_T);
  return formatTonnesRange(load.lowT, load.highT);
}

function run(state: ReadoutState): RunReading {
  return liveReading(state);
}

export const STARSHIP_CATCH_READOUTS: readonly Readout<ReadoutState>[] = [
  {
    id: 'height',
    labelKey: 'readouts.height',
    numeric: true,
    value: (state) => heightText(run(state)),
  },
  {
    id: 'speed',
    labelKey: 'readouts.speed',
    numeric: true,
    value: (state) => speedText(run(state)),
  },
  {
    id: 'engines',
    labelKey: 'readouts.engines',
    numeric: true,
    value: (state) => enginesText(run(state)),
    tone: (state) => (run(state).vehicle.enginesLit > 0 ? THEME.flame : THEME.text),
  },
  {
    id: 'toCatch',
    labelKey: 'readouts.toCatch',
    numeric: true,
    value: (state) => toCatchText(run(state)),
  },
  {
    id: 'load',
    labelKey: 'readouts.load',
    numeric: true,
    value: (state) => loadText(run(state)),
    meter: { share: (state) => run(state).load.share, fill: THEME.armForce },
  },
];
