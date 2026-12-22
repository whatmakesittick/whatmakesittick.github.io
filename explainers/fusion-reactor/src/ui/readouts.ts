import type { Readout } from '@core/explainer';
import { t } from '@core/i18n';
import { FULL_POWER } from '../model/shot';
import { hasPlasma, liveShot, neverForms, plasmaCurrent } from '../state';
import type { FusionStoreState } from '../state';
import { THEME } from '../theme';
import {
  clockDigits,
  formatFusion,
  formatMegaamperes,
  formatMillionDegrees,
  formatPower,
  formatSeconds,
  formatTwist,
} from './format';

type ReadoutState = FusionStoreState;

export const NEUTRAL_TONE = 'var(--text)';
export const WARNING_TONE = THEME.wallHit;

function clockText(state: ReadoutState): string {
  return formatSeconds(liveShot(state).clock, clockDigits(state.phase, state.ending));
}

export function temperatureText(state: ReadoutState): string {
  const shot = liveShot(state);
  return hasPlasma(shot) ? formatMillionDegrees(shot.temperature) : t('units.noPlasma');
}

export function currentText(state: ReadoutState): string {
  return formatMegaamperes(plasmaCurrent(liveShot(state)));
}

export function twistText(state: ReadoutState): string {
  return formatTwist(liveShot(state).twist);
}

export function fusionText(state: ReadoutState): string {
  return formatFusion(liveShot(state).fusionPower);
}

function powerText(state: ReadoutState): string {
  if (state.temperature !== null) return fusionText(state);
  const { fusionPower, heatingPower } = liveShot(state);
  return formatPower(fusionPower, heatingPower);
}

function twistTone(state: ReadoutState): string {
  return neverForms(state, liveShot(state)) ? WARNING_TONE : NEUTRAL_TONE;
}

export const FUSION_READOUTS: readonly Readout<ReadoutState>[] = [
  { id: 'clock', labelKey: 'readouts.clock', numeric: true, value: clockText },
  { id: 'temperature', labelKey: 'readouts.temperature', numeric: true, value: temperatureText },
  {
    id: 'current',
    labelKey: 'readouts.current',
    numeric: true,
    value: currentText,
    meter: {
      share: (state) => plasmaCurrent(liveShot(state)) / FULL_POWER.current,
      fill: THEME.plasmaEdge,
    },
  },
  {
    id: 'twistLaps',
    labelKey: 'readouts.twistLaps',
    numeric: true,
    value: twistText,
    tone: twistTone,
  },
  { id: 'power', labelKey: 'readouts.power', numeric: true, value: powerText },
];
