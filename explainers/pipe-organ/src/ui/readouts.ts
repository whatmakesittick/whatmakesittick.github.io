import type { Readout } from '@core/explainer';
import { formatNumber } from '@core/format';
import { noteHz } from '../model/scale';
import { speechAt } from '../model/speech';
import type { PipeOrganStoreState } from '../state';
import { THEME } from '../theme';
import { formatMm, formatNoteHz, formatPercent } from './format';

function speakingPipes(state: PipeOrganStoreState) {
  return speechAt(state).pipes.filter((pipe) => pipe.level > 0);
}

export function toneShare(state: PipeOrganStoreState): number {
  const speaking = speakingPipes(state);
  if (speaking.length === 0) return 0;
  return speaking.reduce((sum, pipe) => sum + pipe.level, 0) / speaking.length;
}

export const PIPE_ORGAN_READOUTS: readonly Readout<PipeOrganStoreState>[] = [
  {
    id: 'note',
    labelKey: 'readouts.note',
    numeric: true,
    value: ({ note }) => formatNoteHz(note, noteHz(note)),
  },
  {
    id: 'pressure',
    labelKey: 'readouts.pressure',
    numeric: true,
    value: ({ blower, windMm }) => formatMm(blower ? windMm : 0),
  },
  {
    id: 'pipes',
    labelKey: 'readouts.pipes',
    numeric: true,
    value: (state) => formatNumber(speakingPipes(state).length),
  },
  {
    id: 'tone',
    labelKey: 'readouts.tone',
    numeric: true,
    value: (state) => formatPercent(toneShare(state)),
    meter: { share: toneShare, fill: THEME.speak },
  },
];
