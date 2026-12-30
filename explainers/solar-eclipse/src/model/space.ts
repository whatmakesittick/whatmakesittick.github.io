import { smoothstep } from '@core/math';
import { CITY_IDS, MONTH_IDS } from '../ids';
import type {
  CityId,
  EventId,
  Inputs,
  MonthId,
  MonthsReading,
  PlaceId,
  SpaceReading,
  SpaceView,
} from '../ids';
import { shadowAt } from './elements';
import { EVENTS, moonPath } from './months';
import { PLACES } from './places';
import { EARTH_KM } from './scale';
import { axesOf, groundPoint, probeAt, spotAt, spotHeading } from './shadow';

const RING_FADES = { from: 0.35, to: 1.1 } as const;

function isCity(place: PlaceId): place is CityId {
  return CITY_IDS.some((id) => id === place);
}

function isMonth(event: EventId): event is MonthId {
  return MONTH_IDS.some((id) => id === event);
}

function monthsAt(event: EventId, ut: number): MonthsReading {
  const { nearestUt } = EVENTS[event];
  const gone = Math.abs(shadowAt(event, ut).x - shadowAt(event, nearestUt).x);
  return {
    chosen: isMonth(event) ? event : null,
    ...moonPath(event),
    ring: 1 - smoothstep(gone, RING_FADES.from, RING_FADES.to),
  };
}

export function spaceAt(inputs: Inputs, ut: number, view: SpaceView): SpaceReading {
  const { event, place, pinned, probeKm, distance } = inputs;
  const shadow = shadowAt(event, ut);
  const axes = axesOf(shadow);
  return {
    event,
    shadow,
    axes,
    moon: { x: shadow.x, y: shadow.y, distance: EVENTS[event].moonKm / EARTH_KM },
    distance,
    spot: spotAt(event, ut),
    heading: spotHeading(event, ut),
    pin: pinned && isCity(place) ? { place, at: groundPoint(axes, PLACES[place]) } : null,
    probe: probeKm === null ? null : probeAt(event, ut, probeKm),
    months: view === 'months' ? monthsAt(event, ut) : null,
    tracks: { shown: inputs.view.track, chosen: event },
  };
}
