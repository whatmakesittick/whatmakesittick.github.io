import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { lerp } from '@core/math';
import { applyLens, framingSlopes, lensSlope } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import { ANGLE_IDS, PACKING_IDS } from '../ids';
import type { AngleId, PackingId } from '../ids';
import { FUSE, climbSpeedAt, heightAt } from '../model/flight';
import { WATER } from '../model/geometry';
import { starList } from '../model/packing';
import { BURST_FROM, CYCLE_UNITS, burstAge, timingOf } from '../model/phases';
import { starPosition } from '../model/starMotion';
import { discBeside, poseBesideCard } from './burstRoom';
import type { Corner } from './burstRoom';
import { cameraViews, polarLimit } from './cameraViews';
import { SCENE_OPTIONS } from './sceneOptions';

const FOV = SCENE_OPTIONS.camera?.fov ?? Number.NaN;
const SLOPE = lensSlope(FOV);
const BURST_HEIGHT = heightAt(FUSE.default);
const MOMENTS_SHOWN = 32;
const SLACK = 0.01;
const LEAST_GAP_PX = 8;

interface Stage {
  size: ViewportSize;
  card: Corner;
}

type Pair = readonly [across: number, down: number];

function sizeOf([width, height]: Pair, [right, bottom]: Pair): ViewportSize {
  return { width, height, safe: { top: 0, right, bottom, left: 0 } };
}

function stage(size: Pair, controls: Pair, [right, bottom]: Pair): Stage {
  return { size: sizeOf(size, controls), card: { right, bottom } };
}

const STAGES: Readonly<Record<string, Stage>> = {
  'a large window': stage([962, 966], [206, 189], [189.1, 212.7]),
  'a laptop': stage([834, 900], [206, 175], [168, 190.4]),
  'a small laptop': stage([741, 720], [206, 215], [168, 190.4]),
  'a desktop': stage([1113, 1080], [206, 185], [216, 239.6]),
  'the expanded stage': stage([1660, 966], [206, 145], [216, 239.6]),
  'a phone': stage([390, 421], [10, 95], [106, 106]),
  'a small phone': stage([360, 319], [10, 95], [106, 106]),
  'a phone in landscape': stage([421, 390], [10, 95], [106, 106]),
  'the page of a host': stage([734, 411], [0, 0], [168, 230.4]),
  'the narrow page of a host': stage([526, 294], [0, 0], [112, 152]),
};
const EVERY_STAGE = Object.entries(STAGES);

function poseOn({ size, card }: Stage, packing: PackingId, fuse: number = FUSE.default) {
  return poseBesideCard({ packing, fuse }, size, framingSlopes(size, SLOPE), card);
}

function cameraOn(at: Stage, packing: PackingId): PerspectiveCamera {
  const { position, target } = poseOn(at, packing);
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 8000);
  applyLens(camera, at.size, SLOPE);
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

function agesShown(packing: PackingId): number[] {
  const timing = timingOf({ fuse: FUSE.default, packing });
  return Array.from({ length: MOMENTS_SHOWN + 1 }, (_, step) =>
    burstAge(lerp(BURST_FROM, CYCLE_UNITS, step / MOMENTS_SHOWN), timing),
  ).filter((age) => age !== null);
}

function starsOnScreen(at: Stage, packing: PackingId, angle: AngleId): [x: number, y: number][] {
  const camera = cameraOn(at, packing);
  const { width, height } = at.size;
  const flight = { shellSpeed: climbSpeedAt(FUSE.default), air: 'on' } as const;
  return agesShown(packing).flatMap((age) =>
    starList(packing)
      .filter(({ burn }) => age <= burn)
      .map((star): [number, number] => {
        const [x, y, z] = starPosition(star, age, flight);
        const place = new Vector3(angle === 'side' ? z : x, y, angle === 'side' ? -x : z);
        place.y += BURST_HEIGHT;
        place.project(camera);
        return [((place.x + 1) / 2) * width, ((1 - place.y) / 2) * height];
      }),
  );
}

describe('room for the burst beside the card', () => {
  it.each(EVERY_STAGE)('keeps every star clear of the card and the controls on %s', (_, at) => {
    const { size, card } = at;
    PACKING_IDS.forEach((packing) =>
      ANGLE_IDS.forEach((angle) => {
        const stars = starsOnScreen(at, packing, angle);
        const gaps = stars.map(([x, y]) =>
          Math.hypot(Math.max(x - card.right, 0), Math.max(y - card.bottom, 0)),
        );
        expect(Math.min(...gaps)).toBeGreaterThanOrEqual(LEAST_GAP_PX);
        expect(Math.min(...stars.flat())).toBeGreaterThanOrEqual(0);
        expect(Math.max(...stars.map(([x]) => x))).toBeLessThanOrEqual(
          size.width - size.safe.right,
        );
        expect(Math.max(...stars.map(([, y]) => y))).toBeLessThanOrEqual(
          size.height - size.safe.bottom,
        );
      }),
    );
  });

  it.each(EVERY_STAGE)('gives the burst the largest free disc on %s', (_, { size, card }) => {
    const { x, y, radius } = discBeside(size, card);
    const right = size.width - size.safe.right;
    const bottom = size.height - size.safe.bottom;
    const gap = Math.hypot(Math.max(x - card.right, 0), Math.max(y - card.bottom, 0)) - radius;
    const touchesCard = Math.abs(gap - LEAST_GAP_PX) < SLACK;
    const fills = Math.abs(radius - Math.min(right, bottom) / 2) < SLACK;
    expect(gap).toBeGreaterThanOrEqual(LEAST_GAP_PX - SLACK);
    expect(touchesCard || fills).toBe(true);
  });

  it('finds room beside the card on a stage of any size', () => {
    const lengths = [240, 320, 480, 640, 960, 1600];
    const corners = [106, 200, 240].map((edge): Corner => ({ right: edge, bottom: edge }));
    const crossed = lengths.flatMap((width) =>
      lengths.flatMap((height) =>
        corners.filter((card) => {
          const { x, y, radius } = discBeside(sizeOf([width, height], [10, 95]), card);
          const gap = Math.hypot(Math.max(x - card.right, 0), Math.max(y - card.bottom, 0));
          const inside = x - radius >= -SLACK && y - radius >= -SLACK;
          const fits = x + radius <= width - 10 + SLACK && y + radius <= height - 95 + SLACK;
          const roomy = width - 10 - card.right > 40 || height - 95 - card.bottom > 40;
          const clear = gap - radius >= LEAST_GAP_PX - SLACK;
          return !(radius > 0 && inside && fits && (clear || !roomy));
        }),
      ),
    );
    expect(crossed).toEqual([]);
  });

  it('leaves the burst in the middle where the card is out of its way', () => {
    const { size, card } = STAGES['the expanded stage'];
    const { x, y } = discBeside(size, card);
    expect(x).toBeCloseTo((size.width - size.safe.right) / 2);
    expect(y).toBeCloseTo((size.height - size.safe.bottom) / 2);
  });

  it('comes closer for the ring and the flat patterns than for the ball', () => {
    const { size } = STAGES['a phone'];
    const distance = (packing: PackingId) => {
      const { position, target } = poseOn(STAGES['a phone'], packing);
      return position.distanceTo(target) / size.height;
    };
    expect(distance('double')).toBeCloseTo(distance('ball'));
    (['ring', 'heart', 'smiley', 'star', 'spiral'] as const).forEach((packing) =>
      expect(distance(packing)).toBeLessThan(distance('ball') * 0.85),
    );
  });

  it('stands in the plane of a flat pattern that is seen from the side', () => {
    EVERY_STAGE.forEach(([, at]) => expect(poseOn(at, 'heart').position.x).toBeCloseTo(0));
  });

  it('looks from above the water and inside the limits of the view', () => {
    const { min = 0, max = Infinity } = cameraViews(
      () => {
        throw new Error('region');
      },
      () => null,
    ).pair.distance ?? { min: Infinity };
    EVERY_STAGE.forEach(([, at]) =>
      [FUSE.min, FUSE.default, FUSE.max].forEach((fuse) => {
        const { position, target } = poseOn(at, 'ball', fuse);
        const distance = position.distanceTo(target);
        expect(position.y).toBeGreaterThan(WATER.level);
        expect(distance).toBeGreaterThan(min);
        expect(distance).toBeLessThan(max);
        expect(Math.acos((position.y - target.y) / distance)).toBeLessThanOrEqual(
          polarLimit(target.y, distance) + 1e-6,
        );
      }),
    );
  });
});
