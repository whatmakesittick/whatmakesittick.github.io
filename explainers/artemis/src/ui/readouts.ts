import type { Readout } from '@core/explainer';
import { FULL_MASS } from '../model';
import { liveMass, livePlace, liveSeconds } from '../state';
import type { ArtemisStoreState } from '../state';
import { THEME } from '../theme';
import { clockText, formatHeight, formatMass, formatSpeed } from './format';

export const LAUNCH_TONNES = Object.values(FULL_MASS).reduce((sum, tonnes) => sum + tonnes, 0);

export const ARTEMIS_READOUTS: readonly Readout<ArtemisStoreState>[] = [
  {
    id: 'clock',
    labelKey: 'readouts.clock',
    numeric: true,
    value: (state) => clockText(liveSeconds(state)),
  },
  {
    id: 'height',
    labelKey: 'readouts.height',
    numeric: true,
    value: (state) => formatHeight(livePlace(state).heightKm),
  },
  {
    id: 'speed',
    labelKey: 'readouts.speed',
    numeric: true,
    value: (state) => formatSpeed(livePlace(state).speedKmh),
  },
  {
    id: 'mass',
    labelKey: 'readouts.mass',
    numeric: true,
    value: (state) => formatMass(liveMass(state).total),
    meter: { share: (state) => liveMass(state).total / LAUNCH_TONNES, fill: THEME.mass },
  },
];
