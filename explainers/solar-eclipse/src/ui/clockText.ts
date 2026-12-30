import { t } from '@core/i18n';
import { dayOfYearText, dayText, exactPlaceTime, placeTime, worldTime } from '../dates';
import type { EventId, Inputs, PlaceId, Run } from '../ids';
import { circumstancesOf, clockHoursOf, secondsAt } from '../model';
import { liveRun, liveUt } from '../state/derived';
import type { MomentSource } from '../state/derived';

const SECONDS_COUNT_S = 60;

function secondsCount({ event, place, moonKm }: Run, ut: number): boolean {
  const { c2, c3 } = circumstancesOf(event, place, moonKm);
  return c2 !== null && c3 !== null && ut >= c2 - SECONDS_COUNT_S && ut <= c3 + SECONDS_COUNT_S;
}

function worldClock(event: EventId, ut: number): string {
  return t('units.clock.ut', { time: worldTime(event, ut) });
}

function clockAt(run: Run, ut: number, hours: number): string {
  const exact = run.kind === 'local' && secondsCount(run, ut);
  return (exact ? exactPlaceTime : placeTime)(run.event, ut, hours);
}

export function clockText(run: Run, unit: number): string {
  const { kind, event, place } = run;
  const ut = secondsAt(unit, run);
  const hours = clockHoursOf(place, event);
  if (kind === 'local' && hours !== null) {
    return t('units.clock.local', { time: clockAt(run, ut, hours) });
  }
  if (kind === 'local' || event === 'aug2') return worldClock(event, ut);
  const date = event === 'last' ? dayOfYearText(event, ut) : dayText(event, ut);
  return t('units.clock.dateUt', { date, time: worldTime(event, ut) });
}

function placeName(place: PlaceId): string {
  return t(`controls.placeOptions.${place}`);
}

export function atPlace(time: string, place: PlaceId): string {
  return t('units.clock.at', { time, place: placeName(place) });
}

export function gaugeClock(state: MomentSource & Pick<Inputs, 'probeKm'>): string {
  const run = liveRun(state);
  const { event, place } = run;
  const ut = liveUt(state);
  if (state.probeKm !== null) return t('units.clock.marker', { time: worldTime(event, ut) });
  const hours = clockHoursOf(place, event);
  return hours === null ? worldClock(event, ut) : atPlace(clockAt(run, ut, hours), place);
}
