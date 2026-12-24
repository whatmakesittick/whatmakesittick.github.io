import { FULL_TURN } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import type { PackingId, PaletteId, Point, Star, StarLayer } from '../ids';
import { HEART, INNER, OUTER, RING } from './geometry';
import { CHANGE_SHARE, launchSpeed, starBurn } from './starMotion';

export const BURN_SPREAD = 0.15;
export const CHANGE_SPREAD = 0.07;

const SEED = 1733;
const QUARTER_TURN = Math.PI / 2;
const POLE_GAP_ROWS = 0.35;
const ROW_SQUEEZE = 0.99;
const FIRST_STAGGER = 0.25;
const HALF_STEP = 0.5;
const FUSE_SIDE = -QUARTER_TURN;
const LOBE_RADIUS = 0.5;
const HEART_CORNER = Math.SQRT1_2;
const HEART_MIDDLE = 0.17;
const SIDE_LENGTH = 1;
const HALF_OUTLINE = SIDE_LENGTH + Math.PI * LOBE_RADIUS;

type Flat = readonly [x: number, y: number];

interface Kind {
  size: number;
  layer: StarLayer;
  palette: PaletteId;
}

type Plan = readonly (Kind & { places: readonly Point[] })[];

function starsInRow(rowRadius: number, size: number): number {
  const half = size / 2;
  return half >= rowRadius ? 1 : Math.floor(Math.PI / Math.asin(half / rowRadius));
}

function rowOnCut(orbit: number, count: number): Point[] {
  return Array.from({ length: count - 1 }, (_, index) => {
    const turn = FUSE_SIDE + ((index + 1) / count) * FULL_TURN;
    return [Math.cos(turn) * orbit, Math.sin(turn) * orbit, 0];
  });
}

function staggerOf(row: number): number {
  return FIRST_STAGGER + (row % 2) * HALF_STEP;
}

function rowBeside(orbit: number, tilt: number, size: number, stagger: number): Point[] {
  const rowRadius = orbit * Math.cos(tilt);
  const count = starsInRow(rowRadius, size);
  return Array.from({ length: count }, (_, index) => {
    const turn = FUSE_SIDE + ((index + stagger) / count) * FULL_TURN;
    return [Math.cos(turn) * rowRadius, Math.sin(turn) * rowRadius, orbit * Math.sin(tilt)];
  });
}

function ballPlaces(orbit: number, size: number): Point[] {
  const rows = Math.floor((QUARTER_TURN * orbit) / (size * ROW_SQUEEZE));
  const step = QUARTER_TURN / (rows + POLE_GAP_ROWS);
  const beside = Array.from({ length: rows }, (_, index) => index + 1).flatMap((row) => [
    ...rowBeside(orbit, row * step, size, staggerOf(row)),
    ...rowBeside(orbit, -row * step, size, staggerOf(row + 1)),
  ]);
  return [...rowOnCut(orbit, starsInRow(orbit, size)), ...beside];
}

function ringPlaces(): Point[] {
  return Array.from({ length: RING.count }, (_, index) => {
    const turn = (index / RING.count) * FULL_TURN;
    const depth = Math.sin(turn);
    return [
      Math.cos(turn) * RING.orbit,
      -depth * Math.sin(RING.tilt) * RING.orbit,
      depth * Math.cos(RING.tilt) * RING.orbit,
    ];
  });
}

function rightHalfOutline(along: number): Flat {
  if (along <= SIDE_LENGTH) {
    return [HEART_CORNER * along, HEART_CORNER * (along - SIDE_LENGTH)];
  }
  const turn = (along - SIDE_LENGTH) / LOBE_RADIUS - Math.PI / 4;
  const middle = HEART_CORNER / 2;
  return [middle + Math.cos(turn) * LOBE_RADIUS, middle + Math.sin(turn) * LOBE_RADIUS];
}

function heartOutline(share: number): Flat {
  const along = share * 2 * HALF_OUTLINE;
  if (along <= HALF_OUTLINE) return rightHalfOutline(along);
  const [x, y] = rightHalfOutline(2 * HALF_OUTLINE - along);
  return [-x, y];
}

function heartPlaces(): Point[] {
  const outline = Array.from({ length: HEART.count }, (_, index): Flat => {
    const [x, y] = heartOutline(index / HEART.count);
    return [x, y - HEART_MIDDLE];
  });
  const scale = HEART.reach / Math.max(...outline.map(([x, y]) => Math.hypot(x, y)));
  return outline.map(([x, y]) => [x * scale, y * scale, HEART.plane]);
}

const OUTER_KIND: Kind = { size: OUTER.size, layer: 'outer', palette: 'ball' };
const INNER_KIND: Kind = { size: INNER.size, layer: 'inner', palette: 'core' };
const RING_KIND: Kind = { size: RING.size, layer: 'pattern', palette: 'ring' };
const HEART_KIND: Kind = { size: HEART.size, layer: 'pattern', palette: 'heart' };

const PLANS: Readonly<Record<PackingId, () => Plan>> = {
  ball: () => [{ ...OUTER_KIND, places: ballPlaces(OUTER.orbit, OUTER.size) }],
  double: () => [
    { ...OUTER_KIND, places: ballPlaces(OUTER.orbit, OUTER.size) },
    { ...INNER_KIND, places: ballPlaces(INNER.orbit, INNER.size) },
  ],
  ring: () => [
    { ...RING_KIND, places: ringPlaces() },
    { ...INNER_KIND, places: ballPlaces(INNER.orbit, INNER.size) },
  ],
  heart: () => [{ ...HEART_KIND, places: heartPlaces() }],
};

function spread(random: Random, reachEitherWay: number): number {
  return (random() * 2 - 1) * reachEitherWay;
}

function createStars(packing: PackingId): readonly Star[] {
  const random = seededRandom(SEED);
  return PLANS[packing]()
    .flatMap(({ places, ...kind }) => places.map((place) => ({ ...kind, place })))
    .map(({ place, size, layer, palette }, id) => {
      const far = Math.hypot(...place);
      const burn = starBurn(size);
      return Object.freeze({
        id,
        place,
        direction: [place[0] / far, place[1] / far, place[2] / far] as const,
        speed: launchSpeed(place, size),
        size,
        burn: burn + spread(random, BURN_SPREAD),
        changeAt: burn * CHANGE_SHARE + spread(random, CHANGE_SPREAD),
        layer,
        palette,
      });
    });
}

const lists = new Map<PackingId, readonly Star[]>();

export function starList(packing: PackingId): readonly Star[] {
  let list = lists.get(packing);
  if (!list) {
    list = Object.freeze(createStars(packing));
    lists.set(packing, list);
  }
  return list;
}

const LONGEST_BURN: Readonly<Record<PackingId, number>> = {
  ball: starBurn(OUTER.size),
  double: starBurn(OUTER.size),
  ring: starBurn(RING.size),
  heart: starBurn(HEART.size),
};

export function longestBurn(packing: PackingId): number {
  return LONGEST_BURN[packing];
}

export function isFlat(packing: PackingId): boolean {
  return packing === 'heart';
}
