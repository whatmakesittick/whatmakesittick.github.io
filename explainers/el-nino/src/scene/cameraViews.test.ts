import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { ViewportSize } from '@core/scene/lens';
import { regionFromSpec } from '@core/scene/regions';
import { CAMERA_VIEW_IDS } from '../ids';
import type { CameraView, Point } from '../ids';
import { REGION_BOXES, SATELLITE_Y, SCHOOL, SLAB, UPWELLING_X } from '../model/layout';
import { altitudeToY, depthToY, lonToX } from '../model/scale';
import { SHOTS, areaShape, cameraViews, viewPose } from './cameraViews';
import { SCENE_OPTIONS } from './index';
import {
  DESKTOP,
  EVERY_STAGE,
  PHONE_EXPANDED,
  PHONE_PAGE,
  PHONE_STAGES,
  slopesOf,
} from './stages.testkit';

const GLASS_Z = 0;
const BURST_KM = 1.5;
const FIRST_BURST = { west: 156, east: 174 } as const;
const STORMS_AT_HOME = { west: 122, middle: 132 } as const;
const { fov, near, far } = { ...SCENE_OPTIONS.camera };

function borderAt(lonE: number, metres: number): Point {
  return [lonToX(lonE), depthToY(metres), GLASS_Z];
}

function skyAt(lonE: number, kilometres: number): Point {
  return [lonToX(lonE), altitudeToY(kilometres), GLASS_Z];
}

const COAST_ON_THE_GLASS: Point = [lonToX(280), 0, GLASS_Z];

const MUST_BE_SEEN: Readonly<Record<CameraView, readonly Point[]>> = {
  tank: [
    [SLAB.west, SLAB.floor, SLAB.south],
    [SLAB.east, SLAB.floor, SLAB.south],
    [SLAB.west, 0, SLAB.north],
    [SLAB.east, 0, SLAB.north],
    borderAt(120, 160),
    borderAt(280, 40),
    skyAt(140, 14),
  ],
  coast: [
    [SCHOOL.x, depthToY(30), SCHOOL.z],
    [UPWELLING_X, depthToY(60), SCHOOL.z],
    COAST_ON_THE_GLASS,
  ],
  crossing: [
    skyAt(FIRST_BURST.west, BURST_KM),
    skyAt(FIRST_BURST.east, BURST_KM),
    borderAt(165, 160),
    borderAt(280, 40),
    COAST_ON_THE_GLASS,
  ],
  sky: [skyAt(190, 15), skyAt(270, 12), borderAt(150, 160), borderAt(280, 40), COAST_ON_THE_GLASS],
  storms: [
    skyAt(STORMS_AT_HOME.west, 12),
    skyAt(STORMS_AT_HOME.middle, 15),
    skyAt(200, 15),
    borderAt(170, 150),
    borderAt(270, 60),
    COAST_ON_THE_GLASS,
  ],
  watch: [
    borderAt(170, 150),
    borderAt(265, 50),
    [lonToX(212), SLAB.floor, GLASS_Z],
    [lonToX(212), SATELLITE_Y, GLASS_Z],
  ],
  west: [borderAt(122, 160), borderAt(150, 160), [lonToX(125), 0, -4], skyAt(140, 10)],
  sheet: [
    [SLAB.west, 0, SLAB.south],
    [SLAB.east, 0, SLAB.south],
    [SLAB.west, 0, SLAB.north],
    [SLAB.east, 0, SLAB.north],
  ],
};

function framed(view: CameraView, size: ViewportSize) {
  const slopes = slopesOf(size);
  const pose = viewPose(view, (id, shape) => regionFromSpec(REGION_BOXES[shape][id]), slopes);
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

describe('el nino camera views', () => {
  it('takes the stage of a phone for wide and its full screen for tall', () => {
    expect(areaShape(slopesOf(PHONE_PAGE))).toBe('wide');
    expect(areaShape(slopesOf(PHONE_EXPANDED))).toBe('tall');
    expect(areaShape(slopesOf(DESKTOP))).toBe('wide');
  });

  describe.each(EVERY_STAGE)('on %s', (_name, size) => {
    it.each(CAMERA_VIEW_IDS)('opens %s above the sea and inside its zoom limits', (view) => {
      const { position, target } = framed(view, size);
      const { min, max } = SHOTS[view].distance;
      const distance = position.distanceTo(target);
      expect(distance).toBeGreaterThan(min);
      expect(distance).toBeLessThan(max);
      expect(position.y).toBeGreaterThan(0);
    });
  });

  describe.each(PHONE_STAGES)('on %s', (_name, size) => {
    it.each(CAMERA_VIEW_IDS)('shows in %s what the chapter talks about', (view) => {
      const { fits } = framed(view, size);
      expect(MUST_BE_SEEN[view].filter((point) => !fits(point))).toEqual([]);
    });

    it('fills the stage instead of leaving the ocean small in the middle', () => {
      CAMERA_VIEW_IDS.filter((view) => view !== 'sheet').forEach((view) => {
        const { shares } = framed(view, size);
        const { x, y, z } = REGION_BOXES[areaShape(slopesOf(size))][view];
        const reach = x.flatMap((atX) =>
          y.flatMap((atY) =>
            z.map((atZ) => {
              const { across, up } = shares([atX, atY, atZ]);
              return Math.max(Math.abs(across), Math.abs(up));
            }),
          ),
        );
        expect(Math.max(...reach), view).toBeGreaterThan(0.8);
      });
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
