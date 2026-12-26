import { FULL_TURN, clamp, toRadians, wrapInto } from '@core/math';
import type { Point, RouteId, SatellitePick } from '../ids';
import { orbitAngle, picksOf, satelliteAt } from './constellation';
import { BOAT_AT, PLACES } from './layout';
import { directionOf, dot, elevationDeg, geographic, hopKm, slantKm } from './scale';

export const SKY_RANGE = { min: 0, max: 240, step: 5 } as const;
export const SLOT_SECONDS = 15;

const LAST_SLOT = SKY_RANGE.max / SLOT_SECONDS;
const SETTLING_SLOTS = 8;
const LEAST_ELEVATION_DEG = { boat: 45, station: 40, near: 40 } as const;
const LONGEST_DETOUR_KM = 200;
const CANDIDATES = {
  around: geographic(46, -22),
  within: Math.cos(toRadians(28)),
  atSeconds: 60,
} as const;
const EASTWARD = { from: -FULL_TURN / 4, span: toRadians(190) } as const;

const OCEAN_BOAT = directionOf(BOAT_AT.ocean);
const NEAR_BOAT = directionOf(BOAT_AT.near);
const STATION = directionOf(PLACES.station);

export interface ScheduleSlot {
  readonly first: SatellitePick;
  readonly relay: SatellitePick;
  readonly last: SatellitePick;
  readonly near: SatellitePick;
}

type Score = (pick: SatellitePick) => number;

export function slotAt(skySeconds: number): number {
  return clamp(Math.floor(skySeconds / SLOT_SECONDS), 0, LAST_SLOT);
}

function candidates(): SatellitePick[] {
  return picksOf('mid').filter(
    (pick) => dot(satelliteAt(pick, CANDIDATES.atSeconds), CANDIDATES.around) > CANDIDATES.within,
  );
}

function fliesEast(pick: SatellitePick, skySeconds: number): boolean {
  return wrapInto(orbitAngle(pick, skySeconds) - EASTWARD.from, FULL_TURN) < EASTWARD.span;
}

function bestOf(picks: readonly SatellitePick[], score: Score): SatellitePick {
  const scores = picks.map(score);
  return picks[scores.indexOf(Math.max(...scores))];
}

function between(a: Point, b: Point): Point {
  const sum: Point = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const length = Math.hypot(...sum);
  return [sum[0] / length, sum[1] / length, sum[2] / length];
}

class SlotSky {
  private readonly start: number;
  private readonly open: readonly SatellitePick[];

  constructor(index: number, picks: readonly SatellitePick[]) {
    this.start = index * SLOT_SECONDS;
    this.open = picks.filter((pick) => fliesEast(pick, this.start));
  }

  private middle(pick: SatellitePick): Point {
    return satelliteAt(pick, this.start + SLOT_SECONDS / 2);
  }

  private lowest(pick: SatellitePick, place: Point): number {
    return Math.min(
      elevationDeg(satelliteAt(pick, this.start), place),
      elevationDeg(satelliteAt(pick, this.start + SLOT_SECONDS), place),
    );
  }

  private wayKm(first: SatellitePick, last: SatellitePick): number {
    const from = this.middle(first);
    const over = this.middle(last);
    return hopKm(from, over) + slantKm(over, STATION);
  }

  firstFor(current?: SatellitePick): SatellitePick {
    const serves = (pick: SatellitePick) =>
      this.lowest(pick, OCEAN_BOAT) >= LEAST_ELEVATION_DEG.boat;
    if (current && serves(current)) return current;
    return bestOf(this.open.filter(serves), (pick) => elevationDeg(this.middle(pick), OCEAN_BOAT));
  }

  lastFor(first: SatellitePick, current?: SatellitePick): SatellitePick {
    const serves = (pick: SatellitePick) =>
      this.lowest(pick, STATION) >= LEAST_ELEVATION_DEG.station;
    const shortest = bestOf(this.open.filter(serves), (pick) => -this.wayKm(first, pick));
    if (!current || !serves(current)) return shortest;
    const detourKm = this.wayKm(first, current) - this.wayKm(first, shortest);
    return detourKm > LONGEST_DETOUR_KM ? shortest : current;
  }

  relayFor(first: SatellitePick, last: SatellitePick): SatellitePick {
    const halfWay = between(this.middle(first), this.middle(last));
    const others = this.open.filter((pick) => pick !== first && pick !== last);
    return bestOf(others, (pick) => -hopKm(this.middle(pick), halfWay));
  }

  nearFor(current?: SatellitePick): SatellitePick {
    const lower = (elevationOver: (place: Point) => number) =>
      Math.min(elevationOver(NEAR_BOAT), elevationOver(STATION));
    const serves = (pick: SatellitePick) =>
      lower((place) => this.lowest(pick, place)) >= LEAST_ELEVATION_DEG.near;
    if (current && serves(current)) return current;
    return bestOf(this.open.filter(serves), (pick) =>
      lower((place) => elevationDeg(this.middle(pick), place)),
    );
  }

  after(previous?: ScheduleSlot): ScheduleSlot {
    const first = this.firstFor(previous?.first);
    const last = this.lastFor(first, previous?.last);
    return { first, last, relay: this.relayFor(first, last), near: this.nearFor(previous?.near) };
  }
}

function computeSchedule(): readonly ScheduleSlot[] {
  const picks = candidates();
  const slots: ScheduleSlot[] = [];
  for (let index = -SETTLING_SLOTS; index <= LAST_SLOT; index += 1) {
    slots.push(new SlotSky(index, picks).after(slots.at(-1)));
  }
  return slots.slice(SETTLING_SLOTS);
}

let schedule: readonly ScheduleSlot[] | null = null;

export function skySchedule(): readonly ScheduleSlot[] {
  schedule ??= computeSchedule();
  return schedule;
}

export function satellitesOf(route: RouteId, slot: number): readonly SatellitePick[] {
  const { first, relay, last, near } = skySchedule()[slot];
  return route === 'near' ? [near] : [first, relay, last];
}

export interface Choices {
  readonly total: number;
  readonly changed: number;
}

export function choicesUntil(route: RouteId, skySeconds: number): Choices {
  const total = slotAt(skySeconds);
  const served = skySchedule()
    .slice(0, total + 1)
    .map((_, slot) => satellitesOf(route, slot)[0]);
  const changed = served.filter((pick, slot) => slot > 0 && pick !== served[slot - 1]).length;
  return { total, changed };
}
