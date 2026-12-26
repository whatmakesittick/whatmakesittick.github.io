import type { Readout } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { CYCLE } from '../model/clock';
import { raceTimes } from '../model/race';
import { liveLife, liveMessage, livePath, liveRace } from '../state';
import type { StarlinkStoreState } from '../state';
import { THEME } from '../theme';
import { formatPhase, msText } from '../timeline';
import { formatKilometres, rounded } from './format';

const WAY_STEP_KM = 100;
const HEIGHT_STEP_KM = 10;

function clockText(state: StarlinkStoreState): string {
  if (liveRace(state) || liveLife(state)) return formatPhase(state.phase, state);
  const total = formatNumber(Math.round(livePath(state).totalMs));
  return t('units.clock', { now: msText(state, state.phase), total });
}

function clockShare(state: StarlinkStoreState): number {
  const race = liveRace(state);
  if (race) return Math.min(1, race.ms / raceTimes(race.id).finishMs);
  if (liveLife(state)) return state.phase / CYCLE;
  return liveMessage(state).ms / livePath(state).totalMs;
}

function distanceText(state: StarlinkStoreState): string {
  const race = liveRace(state);
  if (race) return formatKilometres(race.spaceShare * race.spaceKm, WAY_STEP_KM);
  const life = liveLife(state);
  if (life) {
    return t('units.up', { value: formatNumber(rounded(life.heightKm, HEIGHT_STEP_KM)) });
  }
  return formatKilometres(liveMessage(state).km, WAY_STEP_KM);
}

function whereText(state: StarlinkStoreState): string {
  if (liveRace(state)) return t('units.where.race');
  return t(`units.where.${liveLife(state)?.stage ?? liveMessage(state).where}`);
}

export const STARLINK_READOUTS: readonly Readout<StarlinkStoreState>[] = [
  {
    id: 'clock',
    labelKey: 'readouts.clock',
    numeric: true,
    value: clockText,
    meter: { share: clockShare, fill: THEME.light },
  },
  { id: 'distance', labelKey: 'readouts.distance', numeric: true, value: distanceText },
  { id: 'where', labelKey: 'readouts.where', numeric: false, value: whereText },
];
