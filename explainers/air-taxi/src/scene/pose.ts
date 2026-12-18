import type { FlightReading, Point, StationId } from '../ids';
import { STATION_IDS } from '../ids';
import { axisAt, hingeOf, hubAt } from '../model/layout';
import { ROUTE_HEADING_RAD } from '../model/scale';
import type { DiscFrame } from './parts/types';

export interface PodFrame {
  readonly hinge: Point;
  readonly hub: Point;
  readonly axis: Point;
}

export function aircraftPosition(flight: FlightReading): Point {
  return [flight.worldX, flight.worldY, 0];
}

export function aircraftHeading(): number {
  return ROUTE_HEADING_RAD;
}

export function podFrame(station: StationId, tiltDeg: number): PodFrame {
  return { hinge: hingeOf(station), hub: hubAt(station, tiltDeg), axis: axisAt(tiltDeg) };
}

export function discFrames(flight: FlightReading): readonly DiscFrame[] {
  return STATION_IDS.map((station, i) => {
    const { hub, axis } = podFrame(station, flight.podTilt[i]);
    return {
      station,
      centre: hub,
      axis,
      rpm: flight.rpm[i],
      share: flight.shares[i],
      stopped: flight.stopped[i],
    };
  });
}

export function toWorld(flight: FlightReading, [x, y, z]: Point): Point {
  const [ox, oy, oz] = aircraftPosition(flight);
  return [ox + x, oy + y, oz + z];
}
