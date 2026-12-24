import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { FramingSlopes } from '@core/scene/lens';
import type { CameraView } from '../ids';
import { EXCHANGERS, PUMP_PLACE, trackAngle } from '../model';
import type { ScenePoint } from '../model';
import { WIDE_SHOTS, packOutline, viewPose } from './cameraViews';
import type { Screen } from './cameraViews';
import { JUMPER_BOX } from './parts/repair/bay/places';
import { BAY_IN_SCENE } from './parts/site/place';

const FOV = 40;
const SLOPE = Math.tan((FOV * Math.PI) / 360);
const FREE: readonly (readonly [Screen, FramingSlopes])[] = [
  ['desktop', { vertical: SLOPE * 0.79, horizontal: SLOPE * 0.7 }],
  ['desktop', { vertical: SLOPE * 0.74, horizontal: SLOPE * 0.74 }],
  ['desktop', { vertical: SLOPE * 0.83, horizontal: SLOPE * 0.84 }],
  ['phone', { vertical: SLOPE * 0.74, horizontal: SLOPE * 0.98 }],
];
const ROUNDING = 1e-6;

function inFrame(view: CameraView, screen: Screen, slopes: FramingSlopes, point: ScenePoint) {
  const { position, target } = viewPose(view, screen, slopes);
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 2000);
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const local = camera.worldToLocal(new Vector3(...point));
  const across = Math.abs(local.x / local.z) / slopes.horizontal;
  const upright = Math.abs(local.y / local.z) / slopes.vertical;
  return local.z < 0 && Math.max(across, upright) <= 1 + ROUNDING;
}

function expectAll(view: CameraView, points: readonly ScenePoint[]): void {
  FREE.forEach(([screen, slopes]) =>
    points.forEach((point) =>
      expect(inFrame(view, screen, slopes, point), `${view} ${screen} ${point}`).toBe(true),
    ),
  );
}

describe('space station camera views', () => {
  it('keeps both radiator packs and every module in the free part of the stage', () => {
    expectAll('station', WIDE_SHOTS.station.outline);
  });

  it('shows both packs from root to tip at every joint angle of a day', () => {
    const joints = Array.from({ length: 201 }, (_, index) => trackAngle(index / 10));
    expectAll('wings', [...packOutline('port', joints), ...packOutline('starboard', joints)]);
  });

  it('follows the turn of loop A while loop B is down', () => {
    const joints = Array.from({ length: 145 }, (_, index) => trackAngle(60 + index / 10));
    expectAll(
      'loops',
      packOutline(
        'starboard',
        joints.map((joint) => Math.max(joint, 0)),
      ),
    );
  });

  it('shows the close subjects whole', () => {
    expectAll('box', [PUMP_PLACE.centre]);
    expectAll('wall', [EXCHANGERS.port.centre, EXCHANGERS.starboard.centre]);
    const jumperBox = new Vector3(...JUMPER_BOX).applyMatrix4(BAY_IN_SCENE).toArray();
    expectAll('site', [PUMP_PLACE.centre, jumperBox]);
  });
});
