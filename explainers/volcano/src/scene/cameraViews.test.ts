import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { CameraPose } from '@core/scene/frameBox';
import { applyLens, lensSlope } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import { CAMERA_VIEW_IDS, LOOK_IDS } from '../ids';
import type { CameraView, LookId } from '../ids';
import {
  CAMERA,
  COLUMNS,
  COLUMN_AT,
  DEPTH_RANGE,
  PIPE_CLOSE_UP,
  RECORDS,
  TOWER,
  VENTS,
  blockEdgeM,
  depthOf,
  downwindPoint,
  pipePoint,
  toUnits,
} from '../model';
import { SHOTS, areaShape, viewPose } from './cameraViews';
import { regionBox } from './pose';
import { DESKTOP, EVERY_STAGE, PHONE_PAGE, slopesOf } from './stages.testkit';

const TOLERANCE_PX = 1;
const LABELS_ENTER_PX = 50;
const AT_THE_VENT = new Vector3(...pipePoint(0));

function poseOf(
  view: CameraView,
  look: LookId,
  size: ViewportSize,
  pipeAt = AT_THE_VENT,
): CameraPose {
  return viewPose({ view, look, phase: 'fountain' }, regionBox(view, pipeAt), slopesOf(size));
}

function pixel(
  point: Vector3,
  { position, target }: CameraPose,
  size: ViewportSize,
): readonly [x: number, y: number] {
  const camera = new PerspectiveCamera();
  applyLens(camera, size, lensSlope(CAMERA.fov));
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

describe('the views', () => {
  it('know a wide stage from a tall one', () => {
    expect(areaShape(slopesOf(PHONE_PAGE))).toBe('wide');
    expect(areaShape(slopesOf(DESKTOP))).toBe('tall');
  });

  it.each(EVERY_STAGE)('stand within reach of the lens on %s', (_name, size) => {
    CAMERA_VIEW_IDS.forEach((view) =>
      LOOK_IDS.forEach((look) => {
        const { position, target } = poseOf(view, look, size);
        const distance = position.distanceTo(target);
        const { least, most } = SHOTS[view].reach;
        expect(distance * least).toBeGreaterThan(CAMERA.near);
        expect(distance * most).toBeLessThan(CAMERA.far);
      }),
    );
  });

  it.each(EVERY_STAGE)('hold the highest fountain beside the tower on %s', (_name, size) => {
    const camera = poseOf('fountain', 'whole', size);
    const [south, north, tower] = [VENTS.south, VENTS.north, TOWER.at].map(
      (at) => new Vector3(...at),
    );
    [south, north, tower].forEach((foot) => expectClear(foot, camera, size));
    const top = south.clone();
    top.y += toUnits(RECORDS.iki1959);
    expectClear(top, camera, size);
  });

  it.each(EVERY_STAGE)('hold the way of the pieces beside the gauge on %s', (_name, size) => {
    const camera = poseOf('downwindNe', 'whole', size);
    const [foot, edge] = [0, blockEdgeM('southwest')].map(
      (metres) => new Vector3(...downwindPoint('southwest', metres)),
    );
    [foot, edge].forEach((point) => expectClear(point, camera, size));
    expect(pixel(edge, camera, size)[1]).toBeGreaterThan(LABELS_ENTER_PX);
  });

  it.each(EVERY_STAGE)('hold an ash column from its foot to its top on %s', (_name, size) => {
    (['helens', 'pinatubo'] as const).forEach((column) => {
      const camera = poseOf(column, 'whole', size);
      const foot = new Vector3(...COLUMN_AT);
      const top = foot.clone();
      top.y += toUnits(COLUMNS[column].topM);
      [foot, top].forEach((point) => expectClear(point, camera, size));
    });
  });

  it.each(EVERY_STAGE)('ride with the magma at every depth on %s', (_name, size) => {
    const places = [];
    for (let step = DEPTH_RANGE.min; step <= DEPTH_RANGE.max; step += 5) {
      const pipeAt = new Vector3(...pipePoint(depthOf(step)));
      const closeUp = pipeAt.clone().add(new Vector3(...PIPE_CLOSE_UP.offset));
      const camera = poseOf('pipe', 'cut', size, pipeAt);
      [pipeAt, closeUp].forEach((point) => expectClear(point, camera, size));
      places.push(pixel(pipeAt, camera, size));
    }
    const [[x, y]] = places;
    places.forEach((place) => {
      expect(place[0]).toBeCloseTo(x, 3);
      expect(place[1]).toBeCloseTo(y, 3);
    });
  });
});
