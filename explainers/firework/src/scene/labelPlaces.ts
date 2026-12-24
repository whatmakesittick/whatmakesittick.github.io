import type { PackingId, Point, Star } from '../ids';
import { starList } from '../model/packing';

const CHARGE: Readonly<Record<PackingId, Point>> = {
  ball: [-27, -24, 0],
  double: [-37, -29, 0],
  ring: [-37, -29, 0],
  heart: [-51, -43, -1],
};
const CUT_STAR_AIM: Point = [0.9, 0.2, 0];
const CUT_INNER_AIM: Point = [-0.75, 0.66, 0];
const SKY_STAR_AIM: Point = [0.62, 0.5, 0.55];
const SKY_TRAIL_AIM: Point = [0.8, -0.32, 0.45];

export const PLACES = {
  casing: [-72.4, 6, 1],
  sheet: [27, 9, 1],
  fuse: [0, -50, 3],
  outside: [48, 38, 44],
} as const satisfies Record<string, Point>;

export function chargePlace(packing: PackingId): Point {
  return CHARGE[packing];
}

function starToward(packing: PackingId, aim: Point, inner = false): Star {
  const facing = ({ direction }: Star) =>
    direction.reduce((sum, share, axis) => sum + share * aim[axis], 0);
  return starList(packing)
    .filter(({ layer }) => (layer === 'inner') === inner)
    .reduce((best, star) => (facing(star) > facing(best) ? star : best));
}

export function cutStarPlace(packing: PackingId, inner: boolean): Point {
  const { place, size } = starToward(packing, inner ? CUT_INNER_AIM : CUT_STAR_AIM, inner);
  return [place[0], place[1], place[2] + size / 2];
}

export function skyStar(packing: PackingId): Star {
  return starToward(packing, SKY_STAR_AIM);
}

export function trailStar(packing: PackingId): Star {
  return starToward(packing, SKY_TRAIL_AIM);
}
