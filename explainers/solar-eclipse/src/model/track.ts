import type { EventId, TrackId, Vec2, Vec3 } from '../ids';
import { shadowAt } from './elements';
import { EVENTS } from './months';
import { halve } from './search';
import { axesOf, coneRadius, groundUnder, onEarth, onStage, siteOf, spotAt } from './shadow';
import type { Site } from './shadow';

export interface TrackFacts {
  readonly seconds: number;
  readonly widthKm: number;
  readonly speedKmh: number;
  readonly moonKm: number;
}

export const TRACK_FACTS: Readonly<Record<TrackId, TrackFacts>> = {
  last: { seconds: 138, widthKm: 130, speedKmh: 3430, moonKm: 366_974 },
  aug2: { seconds: 383, widthKm: 255, speedKmh: 2400, moonKm: 357_384 },
};

export type DrawnTrackId = TrackId | 'feb6';

export const DRAWN_TRACK_IDS = ['aug2', 'last', 'feb6'] as const satisfies readonly EventId[];

export interface TrackLines {
  readonly middle: readonly Site[];
  readonly north: readonly Site[];
  readonly south: readonly Site[];
}

type Edges = readonly [north: Site, south: Site];

const REACH_S = 7500;
const RATE_STEP_S = 1;
const POINTS = 600;
const SCANS = 40;
const INSIDE = 0.996;
const JUST_INSIDE = 0.9999;

function groundVelocity(event: EventId, ut: number): Vec2 {
  const [shadow, next] = [shadowAt(event, ut), shadowAt(event, ut + RATE_STEP_S)];
  const axes = axesOf(shadow);
  const inward = Math.min(1, INSIDE / Math.hypot(shadow.x, shadow.y));
  const middle = groundUnder(axes, shadow.x * inward, shadow.y * inward) ?? [0, 0, 1];
  const carried = onStage(axesOf(next), onEarth(axes, middle));
  return [
    next.x - shadow.x - (carried[0] - middle[0]),
    next.y - shadow.y - (carried[1] - middle[1]),
  ];
}

function edgesAt(event: EventId, ut: number): Edges | null {
  const shadow = shadowAt(event, ut);
  const axes = axesOf(shadow);
  const [across, up] = groundVelocity(event, ut);
  const height = groundUnder(axes, shadow.x, shadow.y)?.[2] ?? 0;
  const half = Math.abs(coneRadius(shadow, 'dark', height)) / Math.hypot(across, up);
  const under = (share: number): Vec3 | null =>
    groundUnder(axes, shadow.x - share * up * half, shadow.y + share * across * half);
  const shares = [0, ...Array.from({ length: SCANS + 1 }, (_, step) => (2 * step) / SCANS - 1)];
  const inside = shares.find((share) => under(share) !== null);
  if (inside === undefined) return null;
  const edge = (side: 1 | -1): Site => {
    const reach = under(side) ? side : halve((share) => under(share) !== null, inside, side);
    const at = under(reach) ?? under(inside + (reach - inside) * JUST_INSIDE) ?? under(inside);
    return siteOf(onEarth(axes, at ?? [0, 0, 1]));
  };
  return [edge(1), edge(-1)];
}

function whileOnEarth<T>(event: EventId, read: (ut: number) => T | null): T[] {
  const { nearestUt } = EVENTS[event];
  const from = halve((ut) => read(ut) === null, nearestUt - REACH_S, nearestUt);
  const to = halve((ut) => read(ut) !== null, nearestUt, nearestUt + REACH_S);
  return Array.from({ length: POINTS + 1 }, (_, step) => {
    const share = (1 - Math.cos((Math.PI * step) / POINTS)) / 2;
    return read(from + (to - from) * share);
  }).filter((value): value is T => value !== null);
}

const drawn = new Map<DrawnTrackId, TrackLines>();

export function trackOf(event: DrawnTrackId): TrackLines {
  const known = drawn.get(event);
  if (known) return known;
  const edges = whileOnEarth(event, (ut) => edgesAt(event, ut));
  const lines = {
    middle: whileOnEarth(event, (ut) => spotAt(event, ut)).map(({ latitude, longitude }) => ({
      latitude,
      longitude,
    })),
    north: edges.map(([north]) => north),
    south: edges.map(([, south]) => south),
  };
  drawn.set(event, lines);
  return lines;
}
