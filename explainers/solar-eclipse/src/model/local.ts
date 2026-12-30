import { clamp, toDegrees, toRadians, wrapInto } from '@core/math';
import type { EclipseKind, EventId, EyesId, LocalLook, PlaceId, Shadow, Vec2 } from '../ids';
import { coveredShare, lightLeft } from './cover';
import { shadowAt } from './elements';
import { EVENTS } from './months';
import { PLACES } from './places';
import { EARTH_KM } from './scale';
import { halve } from './search';
import { axesOf, basisAt, discsFrom, groundPoint } from './shadow';
import type { Discs, Site } from './shadow';

export const HORIZON_DEG = -0.6;
export const GLASSES_MARGIN_S = 3;

const BEFORE_SUNSET_S = 0.1;

const BEADS_S: Readonly<Record<string, readonly [last: number, first: number]>> = {
  'aug2 tarifa': [-0.2, -1.4],
  'aug2 luxor': [-0.1, -3.15],
  'aug2 mecca': [0, -6.95],
  'last leon': [0.2, -3.3],
};
const BEADS_NEAR_S = 7;
const BEAD_LIGHT = 2.8e-5;
const BEAD_SWELLS_S = 1;

const REACH_S = 3 * 3600;
const SCAN_S = 60;
const DEGREES = 360;

export interface Span {
  readonly from: number;
  readonly to: number;
}

export interface Circumstances {
  readonly kind: EclipseKind;
  readonly c1: number | null;
  readonly c2: number | null;
  readonly c3: number | null;
  readonly c4: number | null;
  readonly max: number;
  readonly dark: Span | null;
  readonly glassesOff: Span | null;
  readonly seconds: number;
  readonly margin: number;
  readonly covered: number;
  readonly altitudeDeg: number;
  readonly zenithAngle: number;
  readonly sunset: number | null;
}

export interface BestView {
  readonly ut: number;
  readonly covered: number;
  readonly altitudeDeg: number;
  readonly seconds: number;
  readonly sunIsUp: boolean;
}

function movedMoon(discs: Discs, zeta: number, event: EventId, moonKm: number | null): number {
  if (moonKm === null) return discs.ratio;
  const gap = zeta * EARTH_KM;
  return (discs.ratio * (EVENTS[event].moonKm - gap)) / (moonKm - gap);
}

interface SeenDiscs {
  readonly offset: Vec2;
  readonly ratio: number;
  readonly separation: number;
}

function discsAt(event: EventId, site: Site, ut: number, moonKm: number | null): SeenDiscs {
  const shadow = shadowAt(event, ut);
  const point = groundPoint(axesOf(shadow), site);
  const discs = discsFrom(shadow, point);
  return { ...discs, ratio: movedMoon(discs, point[2], event, moonKm) };
}

export function altitudeAt(event: EventId, site: Site, ut: number): number {
  const { up } = basisAt(axesOf(shadowAt(event, ut)), site);
  return toDegrees(Math.asin(up[2]));
}

function azimuthAt(event: EventId, site: Site, ut: number): number {
  const { east, north } = basisAt(axesOf(shadowAt(event, ut)), site);
  return wrapInto(toDegrees(Math.atan2(east[2], north[2])), DEGREES);
}

function zenithAngleAt({ d, mu }: Shadow, { latitude, longitude }: Site): number {
  const hour = mu + toRadians(longitude);
  const across = Math.tan(toRadians(latitude)) * Math.cos(d) - Math.sin(d) * Math.cos(hour);
  return Math.atan2(Math.sin(hour), across);
}

function deepestMoment(separation: (ut: number) => number, around: number): number {
  let best = around - REACH_S;
  for (let ut = best; ut <= around + REACH_S; ut += SCAN_S) {
    if (separation(ut) < separation(best)) best = ut;
  }
  const isBefore = (ut: number) => separation(ut + 0.05) < separation(ut - 0.05);
  return halve(isBefore, best - SCAN_S, best + SCAN_S);
}

function kindOf(ratio: number, separation: number): EclipseKind {
  if (separation >= 1 + ratio) return 'none';
  if (separation >= Math.abs(1 - ratio)) return 'partial';
  return ratio >= 1 ? 'total' : 'ring';
}

function spansOf(
  c2: number,
  c3: number,
  beads: readonly [last: number, first: number] | undefined,
): Pick<Circumstances, 'dark' | 'glassesOff'> {
  const quarter = (c3 - c2) / 4;
  if (!beads) {
    const near = Math.min(BEADS_NEAR_S, quarter);
    return { dark: { from: c2, to: c3 }, glassesOff: { from: c2 + near, to: c3 - near } };
  }
  const [from, to] = [c2 + beads[0], c3 + beads[1]];
  return { dark: { from, to }, glassesOff: { from, to: to - Math.min(GLASSES_MARGIN_S, quarter) } };
}

function work(event: EventId, place: PlaceId, moonKm: number | null): Circumstances {
  const site = PLACES[place];
  const seen = (ut: number) => discsAt(event, site, ut, moonKm);
  const max = deepestMoment((ut) => seen(ut).separation, EVENTS[event].nearestUt);
  const { ratio, separation } = seen(max);
  const kind = kindOf(ratio, separation);
  const apart = (ut: number) => seen(ut).separation > 1 + seen(ut).ratio;
  const open = (ut: number) => seen(ut).separation > Math.abs(1 - seen(ut).ratio);
  const enters = (outside: (ut: number) => boolean) => halve(outside, max - REACH_S, max);
  const leaves = (outside: (ut: number) => boolean) =>
    halve((ut) => !outside(ut), max, max + REACH_S);
  const bites = kind !== 'none';
  const inner = kind === 'total' || kind === 'ring';
  const [c2, c3] = inner ? [enters(open), leaves(open)] : [null, null];
  const seconds = c2 === null || c3 === null ? 0 : c3 - c2;
  const beads = moonKm === null ? BEADS_S[`${event} ${place}`] : undefined;
  const spans =
    kind === 'total' && c2 !== null && c3 !== null
      ? spansOf(c2, c3, beads)
      : { dark: null, glassesOff: null };
  const isDown = (ut: number) => altitudeAt(event, site, ut) < HORIZON_DEG;
  const [start, end] = [max - REACH_S, max + REACH_S];
  const sets = !isDown(start) && isDown(end);
  return {
    kind,
    c1: bites ? enters(apart) : null,
    c2,
    c3,
    c4: bites ? leaves(apart) : null,
    max,
    ...spans,
    seconds,
    margin: Math.min(GLASSES_MARGIN_S, seconds / 4),
    covered: coveredShare(ratio, separation),
    altitudeDeg: altitudeAt(event, site, max),
    zenithAngle: zenithAngleAt(shadowAt(event, max), site),
    sunset: sets ? halve((ut) => !isDown(ut), start, end) : null,
  };
}

const worked = new Map<string, Circumstances>();

export function circumstancesOf(
  event: EventId,
  place: PlaceId,
  moonKm: number | null = null,
): Circumstances {
  const key = `${event} ${place} ${moonKm ?? ''}`;
  const known = worked.get(key);
  if (known) return known;
  const fresh = work(event, place, moonKm);
  worked.set(key, fresh);
  return fresh;
}

export function inPicture([east, north]: Vec2, zenithAngle: number): Vec2 {
  const [sine, cosine] = [Math.sin(zenithAngle), Math.cos(zenithAngle)];
  return [north * sine - east * cosine, east * sine + north * cosine];
}

function isWithin(ut: number, span: Span | null): boolean {
  return span !== null && ut >= span.from && ut <= span.to;
}

function eyesOf(ut: number, altitudeDeg: number, { glassesOff }: Circumstances): EyesId {
  if (altitudeDeg < HORIZON_DEG) return 'set';
  return isWithin(ut, glassesOff) ? 'off' : 'on';
}

function coveredAt(ut: number, share: number, { dark }: Circumstances): number {
  if (!dark) return share;
  const beyond = Math.max(dark.from - ut, ut - dark.to);
  return Math.min(share, 1 - BEAD_LIGHT * clamp(beyond / BEAD_SWELLS_S, 0, 1));
}

export function lookAt(
  event: EventId,
  place: PlaceId,
  ut: number,
  moonKm: number | null = null,
): LocalLook {
  const site = PLACES[place];
  const circumstances = circumstancesOf(event, place, moonKm);
  const { offset, ratio, separation } = discsAt(event, site, ut, moonKm);
  const altitudeDeg = altitudeAt(event, site, ut);
  const covered = coveredAt(ut, coveredShare(ratio, separation), circumstances);
  const dark = isWithin(ut, circumstances.dark);
  return {
    ut,
    kind: circumstances.kind,
    ratio,
    separation,
    offset: inPicture(offset, circumstances.zenithAngle),
    covered,
    left: dark ? 0 : lightLeft(covered),
    altitudeDeg,
    azimuthDeg: azimuthAt(event, site, ut),
    dark,
    eyes: eyesOf(ut, altitudeDeg, circumstances),
  };
}

export function seesTheSun(event: EventId, place: PlaceId): boolean {
  return circumstancesOf(event, place).altitudeDeg >= HORIZON_DEG;
}

export function bestView(event: EventId, place: PlaceId): BestView {
  const { c1, max, sunset, covered, altitudeDeg, seconds } = circumstancesOf(event, place);
  if (altitudeDeg >= HORIZON_DEG) return { ut: max, covered, altitudeDeg, seconds, sunIsUp: true };
  if (c1 === null || sunset === null || sunset <= c1) {
    return { ut: max, covered: 0, altitudeDeg, seconds: 0, sunIsUp: false };
  }
  const { ut, ...last } = lookAt(event, place, sunset - BEFORE_SUNSET_S);
  return {
    ut,
    covered: last.covered,
    altitudeDeg: Math.max(0, last.altitudeDeg),
    seconds: 0,
    sunIsUp: true,
  };
}
