import type { Readout } from '@core/explainer';
import { formatNumber } from '@core/format';
import { noteHz } from '../model/scale';
import { speechAt } from '../model/speech';
import { soundingPipes } from '../model/voices';
import type { PipeOrganStoreState } from '../state';
import { THEME } from '../theme';
import { formatMm, formatNoteHz, formatPercent } from './format';

export function toneShare(state: PipeOrganStoreState): number {
  const fed = speechAt(state).pipes.filter((pipe) => pipe.fed > 0);
  if (fed.length === 0) return 0;
  return fed.reduce((sum, pipe) => sum + pipe.level, 0) / fed.length;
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
    value: (state) => formatNumber(soundingPipes(state).length),
  },
  {
    id: 'tone',
    labelKey: 'readouts.tone',
    numeric: true,
    value: (state) => formatPercent(toneShare(state)),
    meter: { share: toneShare, fill: THEME.speak },
  },
];
