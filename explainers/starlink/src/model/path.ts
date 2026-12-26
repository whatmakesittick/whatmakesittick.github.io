import { PHASE_IDS } from '../ids';
import type {
  Leg,
  NodeId,
  PathReading,
  PhaseId,
  Place,
  Point,
  RouteId,
  SpanMs,
  WhereId,
} from '../ids';
import { satelliteAt } from './constellation';
import { BOAT_AT, PLACES } from './layout';
import { satellitesOf, slotAt } from './schedule';
import {
  ORBIT_HEIGHT_KM,
  directionOf,
  elevationDeg,
  glassMs,
  hopKm,
  lightMs,
  slantKm,
  worldPoint,
} from './scale';

export const WAITS_MS = {
  dishOut: 7.5,
  satellite: 0.5,
  stationOut: 1.5,
  server: 6.5,
  stationBack: 4.5,
  dishBack: 1,
} as const;

export const FIBRE_KM = 600;

const SATELLITE_NODES: Readonly<Record<RouteId, readonly NodeId[]>> = {
  ocean: ['first', 'relay', 'last'],
  near: ['first'],
};

type Stretch = Omit<Leg, 'startMs' | 'answer'>;

interface Carrier {
  readonly node: NodeId;
  readonly direction: Point;
}

interface Trip {
  readonly boat: Point;
  readonly carriers: readonly Carrier[];
}

const STATION = directionOf(PLACES.station);

function wait(node: NodeId, where: WhereId, ms: number): Stretch {
  return { kind: 'wait', where, from: node, to: node, km: 0, ms };
}

function radio(from: NodeId, to: NodeId, where: WhereId, km: number): Stretch {
  return { kind: 'radio', where, from, to, km, ms: lightMs(km) };
}

function laser(from: Carrier, to: Carrier): Stretch {
  const km = hopKm(from.direction, to.direction);
  return { kind: 'laser', where: 'laser', from: from.node, to: to.node, km, ms: lightMs(km) };
}

function fibre(from: NodeId, to: NodeId): Stretch {
  return { kind: 'fibre', where: 'cable', from, to, km: FIBRE_KM, ms: glassMs(FIBRE_KM) };
}

function acrossSpace(carriers: readonly Carrier[]): Stretch[] {
  return carriers.flatMap((carrier, index) => {
    const pause = wait(carrier.node, 'satellite', WAITS_MS.satellite);
    return index === 0 ? [pause] : [laser(carriers[index - 1], carrier), pause];
  });
}

function stretchesOf({ boat, carriers }: Trip): Record<PhaseId, Stretch[]> {
  const first = carriers[0];
  const last = carriers[carriers.length - 1];
  const boatKm = slantKm(first.direction, boat);
  const stationKm = slantKm(last.direction, STATION);
  return {
    send: [wait('boat', 'dish', WAITS_MS.dishOut)],
    up: [radio('boat', first.node, 'up', boatKm)],
    space: acrossSpace(carriers),
    down: [
      radio(last.node, 'station', 'down', stationKm),
      wait('station', 'station', WAITS_MS.stationOut),
    ],
    london: [
      fibre('station', 'london'),
      wait('london', 'server', WAITS_MS.server),
      fibre('london', 'station'),
    ],
    back: [
      wait('station', 'station', WAITS_MS.stationBack),
      radio('station', last.node, 'up', stationKm),
      ...acrossSpace(carriers.toReversed()),
      radio(first.node, 'boat', 'down', boatKm),
      wait('boat', 'dish', WAITS_MS.dishBack),
    ],
  };
}

interface Timetable {
  readonly legs: readonly Leg[];
  readonly spansMs: Readonly<Record<PhaseId, SpanMs>>;
}

function timetableOf(stretches: Readonly<Record<PhaseId, readonly Stretch[]>>): Timetable {
  const legs: Leg[] = [];
  let startMs = 0;
  let answer = false;
  const spans = PHASE_IDS.map((phase): [PhaseId, SpanMs] => {
    const phaseStartMs = startMs;
    stretches[phase].forEach((stretch) => {
      legs.push({ ...stretch, startMs, answer });
      startMs += stretch.ms;
      answer ||= stretch.where === 'server';
    });
    return [phase, [phaseStartMs, startMs]];
  });
  return { legs, spansMs: Object.fromEntries(spans) as Record<PhaseId, SpanMs> };
}

function pointsOf({ boat, carriers }: Trip, frame: Place): PathReading['points'] {
  const onGround = (direction: Point) => worldPoint(direction, 0, frame);
  return {
    boat: onGround(boat),
    station: onGround(STATION),
    london: onGround(directionOf(PLACES.london)),
    ...Object.fromEntries(
      carriers.map(({ node, direction }) => [node, worldPoint(direction, ORBIT_HEIGHT_KM, frame)]),
    ),
  };
}

function sumOf(legs: readonly Leg[], value: (leg: Leg) => number): number {
  return legs.reduce((sum, leg) => sum + value(leg), 0);
}

export function readPath(route: RouteId, skySeconds: number): PathReading {
  const slot = slotAt(skySeconds);
  const satellites = satellitesOf(route, slot);
  const boat = directionOf(BOAT_AT[route]);
  const carriers = satellites.map((pick, index) => ({
    node: SATELLITE_NODES[route][index],
    direction: satelliteAt(pick, skySeconds),
  }));
  const trip = { boat, carriers };
  const { legs, spansMs } = timetableOf(stretchesOf(trip));
  return {
    route,
    slot,
    satellites,
    points: pointsOf(trip, BOAT_AT[route]),
    legs,
    spansMs,
    upKm: slantKm(carriers[0].direction, boat),
    elevationDeg: elevationDeg(carriers[0].direction, boat),
    totalKm: sumOf(legs, ({ km }) => km),
    totalMs: spansMs.back[1],
    lightMs: sumOf(legs, ({ kind, ms }) => (kind === 'wait' ? 0 : ms)),
  };
}
