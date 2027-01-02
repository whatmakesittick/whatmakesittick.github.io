import type { Readout } from '@core/explainer';
import { t } from '@core/i18n';
import { shownOf } from '../model/assemblyState';
import { groundWidthM, tornadoOf } from '../model/tornado';
import { ringAt } from '../model/vortex';
import type { TornadoStoreState } from '../state';
import { formatPhase } from '../timeline';
import { gustText, recordText, widthText, windText } from './format';

export function showsTheDay(state: TornadoStoreState): boolean {
  return shownOf(state) === 'clock';
}

export function clockLabelKey(state: TornadoStoreState): string {
  return showsTheDay(state) ? 'readouts.clock' : 'readouts.shown';
}

export function shownWind(state: TornadoStoreState): string {
  switch (shownOf(state)) {
    case 'otherStorm':
    case 'ownVortex':
      return t('units.unknown');
    case 'ring':
      return windText(ringAt(state.ringM).speedMs);
    case 'elReno':
      return recordText('wind', 'elReno');
    case 'house':
      return gustText(state.gustKmh);
    default:
      return windText(tornadoOf(state, state.phase).windMs);
  }
}

export function shownWidth(state: TornadoStoreState): string {
  switch (shownOf(state)) {
    case 'clock':
    case 'drierAir':
    case 'damperAir':
      return widthText(groundWidthM(tornadoOf(state, state.phase)));
    case 'ring':
      return t('units.none');
    default:
      return t('units.unknown');
  }
}

export const TORNADO_READOUTS: readonly Readout<TornadoStoreState>[] = [
  {
    id: 'clock',
    labelKey: 'readouts.clock',
    numeric: true,
    value: (state) => formatPhase(state.phase, state),
  },
  { id: 'wind', labelKey: 'readouts.wind', numeric: true, value: shownWind },
  { id: 'width', labelKey: 'readouts.width', numeric: true, value: shownWidth },
];
