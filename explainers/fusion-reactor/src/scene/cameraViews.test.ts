import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { regionFromSpec } from '@core/scene/regions';
import type { CameraView, MachineId, Point } from '../ids';
import { FLOOR_Y, HALF_TRAVEL_M, WALL_RADIUS, axisDistance } from '../model/geometry';
import { REGION_BOXES } from '../model/regions';
import {
  MAX_POLAR_ANGLE,
  cameraViews,
  insidePose,
  lensZoom,
  polarLimit,
  viewPose,
} from './cameraViews';
import type { Screen, ShotSource } from './cameraViews';

const FOV = 45;
const SLOPE = Math.tan((FOV * Math.PI) / 360);
const DESKTOP = { vertical: SLOPE * 0.8, horizontal: SLOPE * 0.7 };
const PHONE = { vertical: SLOPE * 0.78, horizontal: SLOPE };

function source(screen: Screen, machine: MachineId, variant?: string): ShotSource {
  return {
    region: (id) => regionFromSpec(REGION_BOXES[id]),
    machine: () => machine,
    variant: () => variant,
    screen: () => screen,
  };
}

function seen(
  view: CameraView,
  screen: Screen,
  point: Point,
  machine: MachineId = 'parted',
  variant?: string,
) {
  const slopes = screen === 'phone' ? PHONE : DESKTOP;
  const { position, target } = viewPose(view, source(screen, machine, variant), slopes);
  const camera = new PerspectiveCamera(FOV, 1, 0.02, 80);
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const local = camera.worldToLocal(new Vector3(...point));
  return { x: local.x / -local.z / slopes.horizontal, y: local.y / -local.z / slopes.vertical };
}

function inFrame(point: ReturnType<typeof seen>): boolean {
  return Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1;
}

describe('fusion reactor camera views', () => {
  it('looks between the parted halves at both cut faces and the whole ring', () => {
    (['desktop', 'phone'] as const).forEach((screen) => {
      const slopes = screen === 'phone' ? PHONE : DESKTOP;
      const { position } = viewPose('hall', source(screen, 'parted'), slopes);
      expect(Math.abs(position.x)).toBeLessThan(HALF_TRAVEL_M);
      [-2.45, 2.45].forEach((x) => expect(inFrame(seen('hall', screen, [x, 0, 0]))).toBe(true));
      [-1.9, 1.9].forEach((y) => expect(inFrame(seen('hall', screen, [0, y, 0]))).toBe(true));
    });
  });

  it('shows the closed machine and the person whole', () => {
    [
      [4.7, 0, 0],
      [0, 3, 0],
      [-4.2, FLOOR_Y, 4.2],
    ].forEach((point) =>
      expect(inFrame(seen('hall', 'desktop', point as unknown as Point, 'closed'))).toBe(true),
    );
  });

  it('keeps the eye inside the wall however the reader turns', () => {
    const { position, target } = insidePose();
    const reach = position.distanceTo(target);
    const centre: Point = [target.x, target.y, target.z];
    expect(axisDistance(centre) + reach).toBeLessThan(WALL_RADIUS[1] + 0.01);
    expect(axisDistance(centre) - reach).toBeGreaterThan(WALL_RADIUS[0]);
  });

  it('widens the lens only inside', () => {
    expect(lensZoom('inside')).toBeLessThan(1);
    expect(lensZoom('hall')).toBe(1);
  });

  it('shows the slip from the side: one section on a phone, both on a desktop', () => {
    expect(inFrame(seen('section', 'phone', [0, 0, 3.6], 'half', 'side'))).toBe(true);
    expect(inFrame(seen('section', 'phone', [0, 1.9, 0], 'half', 'side'))).toBe(true);
    [-2.8, 2.8].forEach((z) =>
      expect(inFrame(seen('section', 'desktop', [0, 0, z], 'half', 'side'))).toBe(true),
    );
  });

  it('shows the half machine, the bare ring and the person from above', () => {
    const points: readonly Point[] = [
      [-3.7, 0, 0],
      [2.45, 0, 0],
      [0, 2.2, 0],
      [0.8, FLOOR_Y, 3.9],
    ];
    (['desktop', 'phone'] as const).forEach((screen) =>
      points.forEach((point) => expect(inFrame(seen('section', screen, point, 'half'))).toBe(true)),
    );
  });

  it('limits the zoom only inside and stops above the floor', () => {
    const views = cameraViews(source('desktop', 'closed'));
    expect(views.inside.distance?.max).toBeLessThan(0.6);
    expect(views.hall.distance).toBeUndefined();
    expect(polarLimit(0, 1, FLOOR_Y)).toBe(MAX_POLAR_ANGLE);
    const far = polarLimit(0, 20, FLOOR_Y);
    expect(20 * Math.cos(far)).toBeGreaterThan(FLOOR_Y);
  });
});
