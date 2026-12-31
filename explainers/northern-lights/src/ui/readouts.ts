import type { Readout } from '@core/explainer';
import { liveDrop } from '../state';
import type { AuroraStoreState } from '../state';
import { clockTime } from './clockText';
import { nanoteslaText, sinceText } from './format';

export const AURORA_READOUTS: readonly Readout<AuroraStoreState>[] = [
  {
    id: 'clock',
    labelKey: 'readouts.clock',
    numeric: true,
    value: ({ phase }) => clockTime(phase),
  },
  { id: 'since', labelKey: 'readouts.since', numeric: true, value: sinceText },
  {
    id: 'drop',
    labelKey: 'readouts.drop',
    numeric: true,
    value: (state) => nanoteslaText(liveDrop(state)),
  },
];
