import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { ViewportSize } from '@core/scene/lens';
import { regionFromSpec } from '@core/scene/regions';
import { CAMERA_VIEW_IDS, ROUTE_IDS } from '../ids';
import type { AreaShape, CameraView, Point, RegionId, RouteId } from '../ids';
import { HEIGHTS, HEIGHT_SLIDER, groundAngleRad, heightAt } from '../model/coverage';
import {
  BOAT_AT,
  DECK,
  DISH,
  LIFE_SATELLITE_SPAN,
  PLACES,
  REGION_BOXES,
  footprintRadius,
  ladderBox,
} from '../model/layout';
import { readPath } from '../model/path';
import { EARTH_RADIUS, ORBIT_HEIGHT_KM, directionOf, toUnits, worldPoint } from '../model/scale';
import { SKY_RANGE } from '../model/schedule';
import { SHOTS, areaShape, cameraViews, viewPose, withLabelRoom } from './cameraViews';
import { SCENE_OPTIONS } from './index';
import {
  DESKTOP,
  EVERY_STAGE,
  PHONE_EXPANDED,
  PHONE_PAGE,
  TALL_PHONE_PAGE,
  slopesOf,
} from './stages.testkit';

const { fov, near, far } = { ...SCENE_OPTIONS.camera };
const LABEL_ENTERS_PX = 44;
const BEAM = { length: 4, lean: 0.6 };

function everySky(route: RouteId, pick: (points: Partial<Record<string, Point>>) => Point[]) {
  const steps = (SKY_RANGE.max - SKY_RANGE.min) / SKY_RANGE.step;
  return Array.from({ length: steps + 1 }, (_, step) =>
    pick(readPath(route, step * SKY_RANGE.step).points),
  ).flat();
}

function pointsOfTrip(points: Partial<Record<string, Point>>): Point[] {
  return Object.values(points).filter((point) => point !== undefined);
}

function boatAndFirst({ boat, first }: Partial<Record<string, Point>>): Point[] {
  return pointsOfTrip({ boat, first });
}

const BEAM_END: Point = [
  DISH.along[0] * Math.sin(BEAM.lean) * BEAM.length,
  DECK.dishFaceY + Math.cos(BEAM.lean) * BEAM.length,
  DISH.along[2] * Math.sin(BEAM.lean) * BEAM.length,
];

const MUST_BE_SEEN: Readonly<Record<Exclude<CameraView, 'ladder'>, readonly Point[]>> = {
  deck: [
    [-DISH.length / 2, DECK.dishFaceY, DISH.length / 2],
    [DISH.length / 2, DECK.dishFaceY, -DISH.length / 2],
    BEAM_END,
  ],
  sky: everySky('ocean', boatAndFirst),
  route: everySky('ocean', pointsOfTrip),
  near: everySky('near', pointsOfTrip),
  atlantic: [
    worldPoint(directionOf(PLACES.newYork), 0, BOAT_AT.ocean),
    worldPoint(directionOf(PLACES.newYork), ORBIT_HEIGHT_KM, BOAT_AT.ocean),
    worldPoint(directionOf(PLACES.london), ORBIT_HEIGHT_KM, BOAT_AT.ocean),
    worldPoint(directionOf(PLACES.london), 0, BOAT_AT.ocean),
  ],
  globe: [
    [0, 0, 0],
    [EARTH_RADIUS, -EARTH_RADIUS, 0],
    [-EARTH_RADIUS, -EARTH_RADIUS, 0],
    [0, -EARTH_RADIUS, -EARTH_RADIUS],
    [0, -EARTH_RADIUS, EARTH_RADIUS],
  ],
  stack: [
    [0, 2.5, 0],
    [0, 3.5, 0],
  ],
  column: [
    [0, 0, 0],
    [-1.8, toUnits(300), 0],
    [0, toUnits(480), 0],
    [2.3, toUnits(80), 0],
  ],
  craft: [
    [-LIFE_SATELLITE_SPAN / 2, toUnits(480), 0],
    [LIFE_SATELLITE_SPAN / 2, toUnits(480) + 0.25, 0],
  ],
};

function sightOf(heightKm: number): readonly Point[] {
  const rim = footprintRadius(heightKm);
  const depth = EARTH_RADIUS * (Math.cos(groundAngleRad(heightKm)) - 1);
  return [
    [0, 0, 0],
    [0, toUnits(heightKm), 0],
    [-rim, depth, 0],
    [rim, depth, 0],
  ];
}

function regionAt(heightKm: number) {
  return (id: RegionId, shape: AreaShape) =>
    id === 'ladder'
      ? withLabelRoom(regionFromSpec(ladderBox(heightKm)), heightKm)
      : regionFromSpec(REGION_BOXES[shape][id]);
}

function framed(view: CameraView, size: ViewportSize, heightKm: number = HEIGHTS.low) {
  const slopes = slopesOf(size);
  const pose = viewPose(view, regionAt(heightKm), slopes);
  if (!pose) throw new Error(`No pose for ${view}`);
  const camera = new PerspectiveCamera(fov, 1, near, far);
  camera.position.copy(pose.position);
  camera.lookAt(pose.target);
  camera.updateMatrixWorld();
  const shares = ([x, y, z]: Point) => {
    const local = camera.worldToLocal(new Vector3(x, y, z));
    return {
      across: local.x / -local.z / slopes.horizontal,
      up: local.y / -local.z / slopes.vertical,
      ahead: local.z < 0,
    };
  };
  const fits = (point: Point) => {
    const { across, up, ahead } = shares(point);
    return ahead && Math.abs(across) <= 1 && Math.abs(up) <= 1;
  };
  return { ...pose, shares, fits };
}

function belowTheTopPx(size: ViewportSize, heightKm: number): number {
  const { up } = framed('ladder', size, heightKm).shares([0, toUnits(heightKm), 0]);
  return ((1 - up) * (size.height - size.safe.top - size.safe.bottom)) / 2;
}

const FIXED_VIEWS = CAMERA_VIEW_IDS.filter((view) => view !== 'ladder');

describe('starlink camera views', () => {
  it('takes the stage of a phone for wide and its full screen for tall', () => {
    [PHONE_PAGE, TALL_PHONE_PAGE, DESKTOP].forEach((size) =>
      expect(areaShape(slopesOf(size))).toBe('wide'),
    );
    expect(areaShape(slopesOf(PHONE_EXPANDED))).toBe('tall');
  });

  describe.each(EVERY_STAGE)('on %s', (_name, size) => {
    it.each(CAMERA_VIEW_IDS)('opens %s inside its limits', (view) => {
      const { position, target } = framed(view, size);
      const { distance, maxPolarAngle } = SHOTS[view];
      const eye = position.clone().sub(target);
      expect(eye.length()).toBeGreaterThan(distance.min);
      expect(eye.length()).toBeLessThan(distance.max);
      expect(eye.angleTo(new Vector3(0, 1, 0))).toBeLessThan(maxPolarAngle);
    });

    it.each(FIXED_VIEWS)('shows in %s what the chapter talks about', (view) => {
      const { fits } = framed(view, size);
      expect(MUST_BE_SEEN[view].filter((point) => !fits(point))).toEqual([]);
    });

    it('keeps the satellite, its sight and room for its name at every height', () => {
      const { min, max } = SHOTS.ladder.distance;
      for (let position = 0; position <= HEIGHT_SLIDER.max; position += 5) {
        const heightKm = heightAt(position);
        const { fits, position: eye, target } = framed('ladder', size, heightKm);
        expect(sightOf(heightKm).filter((point) => !fits(point))).toEqual([]);
        expect(belowTheTopPx(size, heightKm)).toBeGreaterThan(LABEL_ENTERS_PX);
        expect(eye.distanceTo(target)).toBeGreaterThan(min);
        expect(eye.distanceTo(target)).toBeLessThan(max);
      }
    });
  });

  it('spreads the ocean route over most of the width of a phone', () => {
    const { shares } = framed('route', PHONE_PAGE);
    const across = MUST_BE_SEEN.route.map((point) => shares(point).across);
    expect(Math.min(...across)).toBeLessThan(-0.75);
    expect(Math.max(...across)).toBeGreaterThan(0.65);
  });

  it('looks north over the route, with the boat at the left and London at the right', () => {
    ROUTE_IDS.forEach((route) => {
      const { boat, station, london } = readPath(route, 0).points;
      if (!boat || !station || !london) throw new Error(`No places on ${route}`);
      const { shares } = framed(route === 'ocean' ? 'route' : 'near', DESKTOP);
      const across = [boat, station, london].map((point) => shares(point).across);
      expect(across).toEqual(across.toSorted((a, b) => a - b));
    });
  });

  it('gives every view its limits and no pose before the scene stands', () => {
    const views = cameraViews(() => null);
    CAMERA_VIEW_IDS.forEach((view) => {
      expect(views[view].distance).toBe(SHOTS[view].distance);
      expect(views[view].follow).toBeUndefined();
      expect(views[view].pose(slopesOf(DESKTOP))).toBeNull();
    });
  });
});
