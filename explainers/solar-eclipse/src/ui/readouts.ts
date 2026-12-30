import type { Readout } from '@core/explainer';
import { liveSpeed, seenSun, shareCovered } from '../state';
import type { EclipseStoreState } from '../state';
import { THEME } from '../theme';
import { gaugeClock } from './clockText';
import { glassesText, percentText, speedText } from './format';

export const ECLIPSE_READOUTS: readonly Readout<EclipseStoreState>[] = [
  { id: 'clock', labelKey: 'readouts.clock', numeric: true, value: gaugeClock },
  {
    id: 'covered',
    labelKey: 'readouts.covered',
    numeric: true,
    value: (state) => percentText(shareCovered(state), seenSun(state).dark),
    meter: { share: shareCovered, fill: THEME.sun },
  },
  {
    id: 'glasses',
    labelKey: 'readouts.glasses',
    numeric: false,
    value: (state) => glassesText(seenSun(state).eyes),
  },
  {
    id: 'speed',
    labelKey: 'readouts.speed',
    numeric: true,
    value: (state) => speedText(liveSpeed(state)),
  },
];
