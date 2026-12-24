import type { PackingId, Point, Star, StarLayer } from '../ids';
import { starList } from '../model/packing';

type Aim = Point;

const CUT_LEFT: Point = [-72.4, 6, 1];
const CHARGE: Readonly<Record<PackingId, Point>> = {
  ball: [-27, -24, 0],
  double: [-37, -29, 0],
  ring: [-37, -29, 0],
  heart: [-51, -43, -1],
};

export const PLACES = {
  casing: CUT_LEFT,
  sheet: [27, 9, 1],
  fuse: [0, -50, 3],
  outside: [48, 38, 44],
} as const satisfies Record<string, Point>;

const CUT_STAR_AIM: Aim = [0.84, 0.54, 0];
const CUT_INNER_AIM: Aim = [-0.75, 0.66, 0];
const SKY_STAR_AIM: Aim = [0.62, 0.5, 0.55];
const SKY_TRAIL_AIM: Aim = [0.8, -0.32, 0.45];
const MAIN_LAYERS: readonly StarLayer[] = ['outer', 'pattern'];
const INNER_LAYERS: readonly StarLayer[] = ['inner'];

export function chargePlace(packing: PackingId): Point {
  return CHARGE[packing];
}

function facing({ direction }: Star, aim: Aim): number {
  return direction.reduce((sum, share, axis) => sum + share * aim[axis], 0);
}

function starToward(packing: PackingId, aim: Aim, layers: readonly StarLayer[]): Star | undefined {
  return starList(packing)
    .filter(({ layer }) => layers.includes(layer))
    .reduce<Star | undefined>(
      (best, star) => (!best || facing(star, aim) > facing(best, aim) ? star : best),
      undefined,
    );
}

function onTop({ place, size }: Star): Point {
  return [place[0], place[1], place[2] + size / 2];
}

export function cutStarPlace(packing: PackingId, inner: boolean): Point | null {
  const star = starToward(
    packing,
    inner ? CUT_INNER_AIM : CUT_STAR_AIM,
    inner ? INNER_LAYERS : MAIN_LAYERS,
  );
  return star ? onTop(star) : null;
}

export function skyStar(packing: PackingId): Star {
  return starToward(packing, SKY_STAR_AIM, MAIN_LAYERS) ?? starList(packing)[0];
}

export function trailStar(packing: PackingId): Star {
  return starToward(packing, SKY_TRAIL_AIM, MAIN_LAYERS) ?? starList(packing)[0];
}
