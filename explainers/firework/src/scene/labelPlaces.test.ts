import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ANGLE_IDS, CAMERA_VIEW_IDS, PACKING_IDS } from '../ids';
import type { AngleId, Point, Star } from '../ids';
import {
  FUSE_PATH,
  OUTER,
  PATTERN,
  SHEET,
  SHELL,
  SHELL_INSIDE,
  SIDE_TURN,
  turned,
} from '../model/geometry';
import { isFlat, isLinedWithStars, starList } from '../model/packing';
import { SHOTS } from './cameraViews';
import { starsInCut } from './geometry/packed';
import {
  casingPlace,
  cutStarPlace,
  cutStarTop,
  fusePlace,
  sheetPlace,
  skyStar,
} from './labelPlaces';

const DOT_MM = 2;
const TURN_STEPS = 30;

function seenBesideShell(place: Point, angle: AngleId): Vector3 {
  const toward = new Vector3(...SHOTS.tall.ride.direction).normalize();
  const seen = new Vector3(...turned(place, angle === 'side' ? SIDE_TURN : 0));
  return seen.addScaledVector(toward, -seen.dot(toward));
}

describe('firework label places', () => {
  it('points at the outline of the smiley, not at its eye', () => {
    [skyStar('smiley').place, cutStarPlace('smiley', false)].forEach(([x, y]) =>
      expect(Math.hypot(x, y)).toBeCloseTo(PATTERN.reach, 0),
    );
    const [x, y] = cutStarTop('smiley');
    expect(Math.abs(Math.hypot(x, y) - PATTERN.reach)).toBeLessThan(PATTERN.size / 2);
  });

  it('points at the right end of the ring, however far the burst has turned', () => {
    [0, SIDE_TURN / 2, SIDE_TURN].forEach((turn) => {
      const across = (star: Star) => turned(star.place, turn)[0];
      const widest = Math.max(...starList('ring').map(across));
      expect(across(skyStar('ring', turn))).toBeGreaterThan(widest * 0.85);
    });
  });

  it.each(PACKING_IDS.filter(isLinedWithStars))(
    'points at the edge of the %s in the sky, from the front and from the side',
    (packing) => {
      const seen = (turn: number) => turned(skyStar(packing, turn).place, turn);
      [0, SIDE_TURN].forEach((turn) => {
        const [x, y] = seen(turn);
        expect(x).toBeGreaterThan(OUTER.orbit / 2);
        expect(Math.hypot(x, y)).toBeGreaterThan(OUTER.orbit * 0.85);
      });
      const path = Array.from({ length: TURN_STEPS + 1 }, (_, step) =>
        seen((step / TURN_STEPS) * SIDE_TURN),
      );
      path.slice(1).forEach(([x, y], step) => {
        const [lastX, lastY] = path[step];
        expect(Math.hypot(x - lastX, y - lastY)).toBeLessThan(OUTER.orbit / 6);
      });
    },
  );

  it.each(PACKING_IDS.filter(isFlat))(
    'stays with one star while the burst of the %s turns',
    (packing) => {
      expect(skyStar(packing, SIDE_TURN)).toBe(skyStar(packing));
    },
  );

  it.each(PACKING_IDS)('points only at stars that the cut shows of the %s', (packing) => {
    const drawn = starsInCut(starList(packing));
    const inner = drawn.some(({ layer }) => layer === 'inner') ? [cutStarPlace(packing, true)] : [];
    [cutStarPlace(packing, false), cutStarTop(packing), ...inner].forEach(([x, y, z]) => {
      const gaps = drawn.map(
        ({ place: [a, b, c], size }) => Math.hypot(a - x, b - y, c - z) - size / 2,
      );
      expect(Math.min(...gaps)).toBeCloseTo(0, 0);
    });
  });

  it.each(PACKING_IDS)('points at the paper sheet of the %s, where it has one', (packing) => {
    ANGLE_IDS.forEach((angle) => {
      const place = sheetPlace(packing, angle);
      expect(place !== null).toBe(isFlat(packing));
      if (!place) return;
      const [x, y] = place;
      expect(Math.hypot(x, y)).toBeLessThan(SHEET.radius);
      expect(Math.abs(x) > FUSE_PATH.width / 2 || y > FUSE_PATH.top).toBe(true);
    });
  });

  it.each(PACKING_IDS.filter(isFlat))('points at paper no star of the %s hides', (packing) => {
    ANGLE_IDS.forEach((angle) => {
      const place = sheetPlace(packing, angle) ?? [Number.NaN, Number.NaN, Number.NaN];
      const paper = seenBesideShell(place, angle);
      starList(packing).forEach((star) =>
        expect(seenBesideShell(star.place, angle).distanceTo(paper), angle).toBeGreaterThan(
          star.size / 2 + DOT_MM,
        ),
      );
    });
  });

  it.each(CAMERA_VIEW_IDS)('points at the wall of the case in the %s view', (view) => {
    PACKING_IDS.forEach((packing) => {
      const [x, y] = casingPlace(view, packing);
      expect(Math.hypot(x, y)).toBeGreaterThan(SHELL_INSIDE);
      expect(Math.hypot(x, y)).toBeLessThan(SHELL.radius);
    });
  });

  it.each(CAMERA_VIEW_IDS)('points at the fuse in the %s view', (view) => {
    PACKING_IDS.forEach((packing) => {
      const [x, y, z] = fusePlace(view, packing);
      expect(Math.abs(x)).toBeLessThan(FUSE_PATH.width / 2);
      expect(y).toBeGreaterThan(FUSE_PATH.bottom);
      expect(y).toBeLessThan(FUSE_PATH.top);
      expect(z).toBeLessThan(FUSE_PATH.width);
    });
  });

  it.each(PACKING_IDS.filter(isFlat))('names the fuse below the %s on the bench', (packing) => {
    const [, y] = fusePlace('bench', packing);
    expect(y).toBeLessThan(-SHELL.radius);
  });

  it.each(PACKING_IDS.filter(isFlat))('names the case above the %s on the bench', (packing) => {
    const [, y] = casingPlace('bench', packing);
    expect(y).toBeGreaterThan(PATTERN.reach + PATTERN.size / 2);
  });
});
