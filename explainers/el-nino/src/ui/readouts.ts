import type { Readout } from '@core/explainer';
import { clamp } from '@core/math';
import { liveOcean } from '../state';
import type { ElNinoStoreState } from '../state';
import { THEME } from '../theme';
import { formatLongPhase } from '../timeline';
import { formatAnomaly, formatDepth } from './format';

const FULL_METER_M = 150;

function monthText(state: ElNinoStoreState): string {
  return formatLongPhase(state.phase, state);
}

export function surfaceText(state: ElNinoStoreState): string {
  return formatAnomaly(liveOcean(state).anomalyC);
}

export function layerText(state: ElNinoStoreState): string {
  return formatDepth(liveOcean(state).eastDepthM);
}

function layerShare(state: ElNinoStoreState): number {
  return clamp(liveOcean(state).eastDepthM / FULL_METER_M, 0, 1);
}

export const EL_NINO_READOUTS: readonly Readout<ElNinoStoreState>[] = [
  { id: 'month', labelKey: 'readouts.month', numeric: true, value: monthText },
  { id: 'surface', labelKey: 'readouts.surface', numeric: true, value: surfaceText },
  {
    id: 'layer',
    labelKey: 'readouts.layer',
    numeric: true,
    value: layerText,
    meter: { share: layerShare, fill: THEME.layer },
  },
];
