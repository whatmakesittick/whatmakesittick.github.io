import type { Readout } from '@core/explainer';
import { t } from '@core/i18n';
import { isSpilling, outputM3s } from '../model';
import { followsClock, liveMinutes, liveTilt, tallestShownM } from '../state';
import type { VolcanoStoreState } from '../state';
import { formatPhase, otherPictureKey } from '../timeline';
import { hasOutput, heightText, outputText, tiltText } from './format';

type LabelKey = (state: VolcanoStoreState) => string;

export const LIVE_LABELS: Readonly<Record<'clock' | 'height', LabelKey>> = {
  clock: (state) => (otherPictureKey(state) === null ? 'readouts.clock' : 'readouts.shown'),
  height: ({ volcano }) => (volcano === 'kilauea' ? 'readouts.height' : 'readouts.column'),
};

function clockText(state: VolcanoStoreState): string {
  return formatPhase(state.phase, state);
}

function shownHeight(state: VolcanoStoreState): string {
  if (state.volcano !== 'kilauea') return t(`units.column.height.${state.volcano}`);
  return heightText(tallestShownM(state));
}

function shownOutput(state: VolcanoStoreState): string {
  if (!followsClock(state)) return t('units.unknown');
  const minutes = liveMinutes(state);
  const output = outputM3s(minutes);
  if (hasOutput(output)) return outputText(output);
  return t(isSpilling(minutes) ? 'units.little' : 'units.none');
}

export function shownTilt(state: VolcanoStoreState): string {
  return followsClock(state) ? tiltText(liveTilt(state)) : t('units.unknown');
}

export const VOLCANO_READOUTS: readonly Readout<VolcanoStoreState>[] = [
  { id: 'clock', labelKey: 'readouts.clock', numeric: true, value: clockText },
  { id: 'height', labelKey: 'readouts.height', numeric: true, value: shownHeight },
  { id: 'output', labelKey: 'readouts.output', numeric: true, value: shownOutput },
];
