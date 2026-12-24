import type { Readout } from '@core/explainer';
import { t } from '@core/i18n';
import { clamp } from '@core/math';
import { liveShow } from '../state';
import type { FireworkStoreState } from '../state';
import { THEME } from '../theme';
import { NO_VALUE, formatClock, formatMetres, formatShellSpeed, formatStarSpeed } from './format';

export const FULL_WIDTH_M = 155;

function clockText(state: FireworkStoreState): string {
  return formatClock(state.phase, liveShow(state).clock);
}

function heightText(state: FireworkStoreState): string {
  const { shell, burst } = liveShow(state);
  return formatMetres(shell.whole ? shell.height : burst.height);
}

export function shellHeightText(state: FireworkStoreState): string {
  return formatMetres(liveShow(state).shell.height);
}

export function speedText(state: FireworkStoreState): string {
  const { shell, burst } = liveShow(state);
  return shell.whole
    ? formatShellSpeed(shell.speed)
    : formatStarSpeed(burst.starSpeed, burst.together);
}

export function widthText(state: FireworkStoreState): string {
  const { burstAge, burst } = liveShow(state);
  return burstAge === null ? t('units.notYet') : formatMetres(burst.width);
}

function widthShare(state: FireworkStoreState): number {
  if (state.finale !== null) return 0;
  return clamp(liveShow(state).burst.width / FULL_WIDTH_M, 0, 1);
}

type Text = (state: FireworkStoreState) => string;

function ofTheShell(text: Text): Text {
  return (state) => (state.finale === null ? text(state) : NO_VALUE);
}

export const FIREWORK_READOUTS: readonly Readout<FireworkStoreState>[] = [
  { id: 'clock', labelKey: 'readouts.clock', numeric: true, value: ofTheShell(clockText) },
  { id: 'height', labelKey: 'readouts.height', numeric: true, value: ofTheShell(heightText) },
  { id: 'speed', labelKey: 'readouts.speed', numeric: true, value: ofTheShell(speedText) },
  {
    id: 'width',
    labelKey: 'readouts.width',
    numeric: true,
    value: ofTheShell(widthText),
    meter: { share: widthShare, fill: THEME.width },
  },
];
