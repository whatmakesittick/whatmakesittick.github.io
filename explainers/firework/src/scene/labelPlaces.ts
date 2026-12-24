import type { AngleId, CameraView, PackingId, Point, Star } from '../ids';
import { SIDE_TURN, turned } from '../model/geometry';
import { isFlat, isLinedWithStars, starList } from '../model/packing';
import { starsInCut } from './geometry/packed';

const BELOW_SHEET: Point = [-26, -62, -1];
const CHARGE: Readonly<Record<PackingId, Point>> = {
  ball: [-27, -24, 0],
  double: [-37, -29, 0],
  ring: BELOW_SHEET,
  heart: BELOW_SHEET,
  smiley: BELOW_SHEET,
  star: BELOW_SHEET,
  spiral: BELOW_SHEET,
};
const BARE_SHEET: Readonly<Record<AngleId, Partial<Readonly<Record<PackingId, Point>>>>> = {
  front: {
    heart: [27, -53, 1],
    smiley: [22, -41, 1],
    star: [18, -56, 1],
    spiral: [24, -55, 1],
  },
  side: {
    heart: [0, 56, 1],
    smiley: [12, 40, 1],
    star: [-24, 52, 1],
    spiral: [0, 44, 1],
  },
};
const CUT_STAR_AIM: Point = [0.9, 0.2, 0];
const CLOSE_UP_AIM: Point = [0.9, 0.3, 0];
const STAR_TOP = { up: 0.7, ahead: 0.7 } as const;
const CUT_INNER_AIM: Point = [-0.75, 0.66, 0];
const SKY_STAR_AIM: Point = [0.62, 0.5, 0.55];
const BALL_SIDE_AIM: Point = [0.06, 0.73, 0.68];
const STARS_MEET_AT = SIDE_TURN * 0.78;
const RING_END_AIM: Point = [0.9, 0.2, 0.3];
const SKY_TRAIL_AIM: Point = [0.8, -0.32, 0.45];

export const PLACES = {
  casing: [-72.4, 6, 1],
  casingAloft: [-27, 68, 1],
  fuse: [0, -50, 3],
  fuseEnd: [0, -87, 6],
  outside: [48, 38, 44],
} as const satisfies Record<string, Point>;

export function casingPlace(view: CameraView, packing: PackingId): Point {
  return view === 'ride' || isFlat(packing) ? PLACES.casingAloft : PLACES.casing;
}

export function fusePlace(view: CameraView, packing: PackingId): Point {
  return view === 'bench' && isFlat(packing) ? PLACES.fuseEnd : PLACES.fuse;
}

export function chargePlace(packing: PackingId): Point {
  return CHARGE[packing];
}

export function sheetPlace(packing: PackingId, angle: AngleId): Point | null {
  return BARE_SHEET[angle][packing] ?? null;
}

function starToward(stars: readonly Star[], aim: Point, inner = false): Star {
  const farthest = ({ place }: Star) => place.reduce((sum, at, axis) => sum + at * aim[axis], 0);
  return stars
    .filter(({ layer }) => (layer === 'inner') === inner)
    .reduce((best, star) => (farthest(star) > farthest(best) ? star : best));
}

function starInCut(packing: PackingId, aim: Point, inner = false): Star {
  return starToward(starsInCut(starList(packing)), aim, inner);
}

export function cutStarPlace(packing: PackingId, inner: boolean): Point {
  const { place, size } = starInCut(packing, inner ? CUT_INNER_AIM : CUT_STAR_AIM, inner);
  return [place[0], place[1], place[2] + size / 2];
}

export function cutStarTop(packing: PackingId): Point {
  const { place, size } = starInCut(packing, CLOSE_UP_AIM);
  const [x, y, z] = place;
  return [x, y + (STAR_TOP.up * size) / 2, z + (STAR_TOP.ahead * size) / 2];
}

function skyAim(packing: PackingId, turn: number): Point {
  if (packing === 'ring') return turned(RING_END_AIM, -turn);
  const isAside = isLinedWithStars(packing) && turn > STARS_MEET_AT;
  return isAside ? BALL_SIDE_AIM : SKY_STAR_AIM;
}

export function skyStar(packing: PackingId, turn = 0): Star {
  return starToward(starList(packing), skyAim(packing, turn));
}

export function trailStar(packing: PackingId): Star {
  return starToward(starList(packing), SKY_TRAIL_AIM);
}
