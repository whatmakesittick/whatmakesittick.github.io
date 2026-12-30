import type { EventId, PlaceId } from '../ids';
import type { Site } from './shadow';

export interface Place extends Site {
  readonly clockHours: number | null;
}

const SPAIN_IN_SUMMER = 2;
const EGYPT_IN_SUMMER = 3;

export const PLACES: Readonly<Record<PlaceId, Place>> = {
  tarifa: { latitude: 36.0139, longitude: -5.606, clockHours: SPAIN_IN_SUMMER },
  luxor: { latitude: 25.6872, longitude: 32.6396, clockHours: EGYPT_IN_SUMMER },
  mecca: { latitude: 21.3891, longitude: 39.8579, clockHours: 3 },
  leon: { latitude: 42.605, longitude: -5.57, clockHours: SPAIN_IN_SUMMER },
  madrid: { latitude: 40.4168, longitude: -3.7038, clockHours: SPAIN_IN_SUMMER },
  paris: { latitude: 48.8566, longitude: 2.3522, clockHours: 2 },
  berlin: { latitude: 52.52, longitude: 13.405, clockHours: 2 },
  kyiv: { latitude: 50.4501, longitude: 30.5234, clockHours: 3 },
  atlantic: { latitude: -31.3, longitude: -48.5, clockHours: null },
};

const SUMMER_EVENTS: ReadonlySet<EventId> = new Set(['aug2', 'last']);

export function clockHoursOf(place: PlaceId, event: EventId): number | null {
  return SUMMER_EVENTS.has(event) ? PLACES[place].clockHours : null;
}
