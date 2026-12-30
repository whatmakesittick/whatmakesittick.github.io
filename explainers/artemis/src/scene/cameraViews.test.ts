import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { CameraPose } from '@core/scene/frameBox';
import { TEXT_OFFSET_PX } from '@core/scene/labelLayout';
import { applyLens, lensSlope } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import { CAMERA_VIEW_IDS } from '../ids';
import type { CameraView, Direction } from '../ids';
import {
  CABIN,
  CORE,
  FLIGHT,
  MOMENTS,
  MOON_RADIUS_KM,
  TOWER,
  WINGS,
  poseAt,
  secondsAt,
  skyAt,
} from '../model';
import { SHOTS, viewPose } from './cameraViews';
import { axisPoint, regionBox } from './pose';
import { SCENE_OPTIONS } from './sceneOptions';
import { EVERY_STAGE, PHONE_EXPANDED, PHONE_PAGE, TALL_PHONE_PAGE, areaOf } from './stages.testkit';

const PHONES = [PHONE_PAGE, TALL_PHONE_PAGE, PHONE_EXPANDED];
const TOLERANCE_PX = 1;
const LONGEST_NAME_PX = 142;
const SHIELD_MARK = [0.9, 2.35] as const;
const FAR = 7000;

function poseOf(view: CameraView, unit: number, size: ViewportSize): CameraPose {
  const pose = poseAt(unit, FLIGHT);
  return viewPose(view, pose, regionBox(view, pose), areaOf(size));
}

function pixel(
  point: Vector3,
  { position, target }: CameraPose,
  size: ViewportSize,
): [number, number] {
  const camera = new PerspectiveCamera();
  applyLens(camera, size, lensSlope(SCENE_OPTIONS.camera?.fov));
  camera.near = 0.3;
  camera.far = 8000;
  camera.updateProjectionMatrix();
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const { x, y } = point.clone().project(camera);
  return [((x + 1) / 2) * size.width, ((1 - y) / 2) * size.height];
}

function expectClear(point: Vector3, pose: CameraPose, size: ViewportSize): void {
  const { width, height, safe } = size;
  const [x, y] = pixel(point, pose, size);
  expect(x).toBeGreaterThanOrEqual(safe.left - TOLERANCE_PX);
  expect(x).toBeLessThanOrEqual(width - safe.right + TOLERANCE_PX);
  expect(y).toBeGreaterThanOrEqual(safe.top - TOLERANCE_PX);
  expect(y).toBeLessThanOrEqual(height - safe.bottom + TOLERANCE_PX);
}

function inTheSky(direction: Direction, { position }: CameraPose): Vector3 {
  return new Vector3(...direction).multiplyScalar(FAR).add(position);
}

function moonLimb(unit: number, pose: CameraPose): readonly Vector3[] {
  const { moon, moonKm } = skyAt(secondsAt(unit, FLIGHT), FLIGHT);
  const axis = new Vector3(...moon);
  const across = new Vector3().crossVectors(axis, new Vector3(0, 1, 0)).normalize();
  const size = Math.asin(MOON_RADIUS_KM / moonKm);
  return [0, 1, 2, 3].map((quarter) => {
    const side = across.clone().applyAxisAngle(axis, (quarter * Math.PI) / 2);
    const limb = axis.clone().multiplyScalar(Math.cos(size)).addScaledVector(side, Math.sin(size));
    return inTheSky(limb.toArray() as unknown as Direction, pose);
  });
}

describe('the views', () => {
  it.each(EVERY_STAGE)('stand at a finite place in front of their subject on %s', (_name, size) => {
    CAMERA_VIEW_IDS.forEach((view) => {
      const { position, target } = poseOf(view, 50, size);
      const distance = position.distanceTo(target);
      expect(Number.isFinite(distance)).toBe(true);
      expect(distance).toBeGreaterThan(SCENE_OPTIONS.camera?.near ?? 0);
      expect(distance * SHOTS[view].reach.most).toBeLessThan(SCENE_OPTIONS.camera?.far ?? 0);
    });
  });

  it.each(EVERY_STAGE)('hold the whole rocket on the pad and in the climb on %s', (_name, size) => {
    const moments = [
      ['pad', [7, 12, 14, 15.4]],
      ['climb', [15.6, 20, 28, 33, 45]],
    ] as const;
    moments.forEach(([view, units]) =>
      units.forEach((unit) => {
        const rocket = poseAt(unit, FLIGHT);
        const camera = poseOf(view, unit, size);
        [0, TOWER.span[1]].forEach((along) =>
          expectClear(new Vector3(...axisPoint(rocket, along)), camera, size),
        );
      }),
    );
  });

  it.each(EVERY_STAGE)('hold the core from its engines to the oxygen on %s', (_name, size) => {
    [12, 20, 30, 36, 44].forEach((unit) => {
      const rocket = poseAt(unit, FLIGHT);
      const camera = poseOf('core', unit, size);
      [CORE.engines[0], CORE.oxygen[1]].forEach((along) =>
        [-CORE.radius, CORE.radius].forEach((side) =>
          expectClear(new Vector3(...axisPoint(rocket, along, side)), camera, size),
        ),
      );
    });
  });

  it.each(EVERY_STAGE)('fill most of the height with the waiting rocket on %s', (_name, size) => {
    const rocket = poseAt(8, FLIGHT);
    const camera = poseOf('pad', 8, size);
    const [foot, tip] = [0, TOWER.span[1]].map(
      (along) => pixel(new Vector3(...axisPoint(rocket, along)), camera, size)[1],
    );
    const share = (foot - tip) / (size.height - size.safe.top - size.safe.bottom);
    expect(share).toBeGreaterThan(0.76);
    expect(share).toBeLessThan(0.84);
  });

  it('come closer to the capsule on a phone, and leave it whole', () => {
    const rocket = poseAt(88, FLIGHT);
    PHONES.forEach((size) => {
      const camera = poseOf('capsule', 88, size);
      const corners = CABIN.span.flatMap((along) =>
        [-CABIN.bottomRadius, CABIN.bottomRadius].map(
          (side) => new Vector3(...axisPoint(rocket, along, side)),
        ),
      );
      corners.forEach((corner) => expectClear(corner, camera, size));
      const box = regionBox('capsule', rocket);
      const loose = viewPose('capsule', rocket, box, { ...areaOf(size), small: false });
      expect(camera.position.distanceTo(camera.target)).toBeLessThan(
        0.8 * loose.position.distanceTo(loose.target),
      );
    });
  });

  it.each(EVERY_STAGE)(
    'leave room for the longest name of the heat shield on %s',
    (_name, size) => {
      const rim = new Vector3(...axisPoint(poseAt(88, FLIGHT), CABIN.span[0], ...SHIELD_MARK));
      const [x] = pixel(rim, poseOf('capsule', 88, size), size);
      expect(x + TEXT_OFFSET_PX + LONGEST_NAME_PX).toBeLessThan(size.width - size.safe.right);
    },
  );

  it('come closer to a leaning rocket than its cube would allow', () => {
    const upright = poseOf('core', 12, PHONE_PAGE);
    const leaning = poseOf('core', 40, PHONE_PAGE);
    expect(leaning.position.distanceTo(leaning.target)).toBeLessThan(
      0.7 * upright.position.distanceTo(upright.target),
    );
  });
});

const SLIVER_PX = 20;

describe('the view behind the Moon', () => {
  it.each(EVERY_STAGE)('holds Orion with its wings, lower left, on %s', (_name, size) => {
    const camera = poseOf('moon', 71.2, size);
    const reach = WINGS.tipToTip / 2;
    [
      [reach, 0],
      [-reach, 0],
      [0, reach],
      [0, -reach],
    ].forEach(([x, y]) => expectClear(new Vector3(x, y, 0), camera, size));
    const [x, y] = pixel(new Vector3(), camera, size);
    expect(x).toBeLessThan((size.width - size.safe.right + size.safe.left) / 2);
    expect(y).toBeGreaterThan((size.height - size.safe.bottom + size.safe.top) / 2);
  });

  it('holds the Moon on a phone, all but a sliver', () => {
    const tall = poseOf('moon', 72, TALL_PHONE_PAGE);
    moonLimb(72, tall).forEach((limb) => {
      const [x, y] = pixel(limb, tall, TALL_PHONE_PAGE);
      expect(x).toBeGreaterThan(-SLIVER_PX);
      expect(x).toBeLessThan(TALL_PHONE_PAGE.width);
      expect(y).toBeGreaterThan(0);
    });
    const short = poseOf('moon', 72, PHONE_PAGE);
    moonLimb(72, short).forEach((limb) => {
      const [, y] = pixel(limb, short, PHONE_PAGE);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(PHONE_PAGE.height - PHONE_PAGE.safe.bottom + 6);
    });
  });

  it.each(EVERY_STAGE)('shows the Earth free beside the rim until it sets on %s', (_name, size) => {
    [70.4, 70.8, 71.2].forEach((unit) => {
      const camera = poseOf('moon', unit, size);
      const { earth } = skyAt(secondsAt(unit, FLIGHT), FLIGHT);
      const [x] = pixel(inTheSky(earth, camera), camera, size);
      expectClear(inTheSky(earth, camera), camera, size);
      moonLimb(unit, camera).forEach((limb) =>
        expect(x).toBeGreaterThan(pixel(limb, camera, size)[0]),
      );
    });
    expect(secondsAt(71.2, FLIGHT)).toBeLessThan(MOMENTS.closest);
  });
});
