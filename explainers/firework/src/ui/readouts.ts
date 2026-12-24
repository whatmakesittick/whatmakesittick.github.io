import type { Readout } from '@core/explainer';
import { t } from '@core/i18n';
import { clamp } from '@core/math';
import { liveShow } from '../state';
import type { FireworkStoreState } from '../state';
import { THEME } from '../theme';
import { formatClock, formatMetres, formatShellSpeed, formatStarSpeed } from './format';

type ReadoutState = FireworkStoreState;

export const FULL_WIDTH_M = 155;

function clockText(state: ReadoutState): string {
  return formatClock(state.phase, liveShow(state).clock);
}

function heightText(state: ReadoutState): string {
  const { shell, burst } = liveShow(state);
  return formatMetres(shell.whole ? shell.height : burst.height);
}

export function shellHeightText(state: ReadoutState): string {
  return formatMetres(liveShow(state).shell.height);
}

export function speedText(state: ReadoutState): string {
  const { shell, burst } = liveShow(state);
  return shell.whole
    ? formatShellSpeed(shell.speed)
    : formatStarSpeed(burst.starSpeed, state.packing);
}

export function widthText(state: ReadoutState): string {
  const { burstAge, burst } = liveShow(state);
  return burstAge === null ? t('units.notYet') : formatMetres(burst.width);
}

function widthShare(state: ReadoutState): number {
  return clamp(liveShow(state).burst.width / FULL_WIDTH_M, 0, 1);
}

export const FIREWORK_READOUTS: readonly Readout<ReadoutState>[] = [
  { id: 'clock', labelKey: 'readouts.clock', numeric: true, value: clockText },
  { id: 'height', labelKey: 'readouts.height', numeric: true, value: heightText },
  { id: 'speed', labelKey: 'readouts.speed', numeric: true, value: speedText },
  {
    id: 'width',
    labelKey: 'readouts.width',
    numeric: true,
    value: widthText,
    meter: { share: widthShare, fill: THEME.width },
  },
];
