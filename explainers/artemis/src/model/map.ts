import { smoothstep } from '@core/math';
import type { Direction, MapLine, MapReading, Point, Run } from '../ids';
import { MOMENTS } from './moments';
import { REAL_PASS, outcomeOf, trackAt, trackOf } from './moonPath';
import { placeAt } from './place';
import { FLIGHT } from './clock';
import { MAP_KM } from './scale';
import { sunInPlane } from './sky';
import { normalised } from './vectors';

export const NEIGHBOUR_PASSES = [3545, 4545, 5545, 7545, 8545, 10_045] as const;

const LINE_POINTS = 220;
const LOOP_POINTS = 160;

interface Flat {
  readonly x: number;
  readonly y: number;
}

function onMap({ x, y }: Flat, moon: Flat): Point {
  const reach = Math.hypot(moon.x, moon.y);
  const [cos, sin] = [moon.x / reach, moon.y / reach];
  return [(x * cos + y * sin) / MAP_KM, 0, (x * sin - y * cos) / MAP_KM];
}

function samples(count: number): readonly number[] {
  return Array.from({ length: count }, (_, index) => index / (count - 1));
}

function lineOf(pass: number): MapLine {
  const track = trackOf(pass);
  const { closestSeconds, endSeconds } = track;
  const half = LINE_POINTS / 2;
  const legs = [
    [MOMENTS.pushEnd, closestSeconds],
    [closestSeconds, endSeconds],
  ] as const;
  return legs.flatMap(([from, to], leg) =>
    samples(half)
      .slice(leg)
      .map((share) => {
        const point = trackAt(track, from + (to - from) * smoothstep(share));
        return onMap(point, point.moon);
      }),
  );
}

const lines = new Map<number, MapLine>();

export function mapLine(pass: number): MapLine {
  const known = lines.get(pass);
  if (known) return known;
  const line = lineOf(pass);
  lines.set(pass, line);
  return line;
}

let loop: MapLine | undefined;

export function firstDayLine(): MapLine {
  loop ??= samples(LOOP_POINTS).map((share) => {
    const { x, y, moonX, moonY } = placeAt(
      MOMENTS.core + share * (MOMENTS.pushEnd - MOMENTS.core),
      FLIGHT,
    );
    return onMap({ x, y }, { x: moonX, y: moonY });
  });
  return loop;
}

export function mapAt(seconds: number, run: Run): MapReading {
  const pass = run.kind === 'aimed' ? run.pass : REAL_PASS;
  const { x, y, moonX, moonY } = placeAt(seconds, run);
  const moon = { x: moonX, y: moonY };
  const [sunX, sunY, sunNorth] = sunInPlane(seconds);
  const [mapX, , mapZ] = onMap({ x: sunX, y: sunY }, moon);
  const sun: Direction = normalised([mapX * MAP_KM, sunNorth, mapZ * MAP_KM]);
  return {
    pass,
    outcome: outcomeOf(pass).kind,
    orion: onMap({ x, y }, moon),
    moon: onMap(moon, moon),
    sun,
    real: mapLine(REAL_PASS),
    chosen: mapLine(pass),
    neighbours: NEIGHBOUR_PASSES.map(mapLine),
    firstDay: firstDayLine(),
  };
}
