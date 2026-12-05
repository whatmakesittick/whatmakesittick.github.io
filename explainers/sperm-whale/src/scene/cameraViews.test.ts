import { Box3, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '@core/scene/camera';
import { NO_SAFE_AREA } from '@core/scene/lens';
import { CAMERA_VIEW_IDS } from '../ids';
import { diveAt } from '../model/dive';
import { MOMENTS } from '../model/moments';
import { unitsAtSeconds } from '../model/timeMap';
import { REGION_SPECS } from '../model/layout';
import { regionFromSpec } from '@core/scene/regions';
import { createCameraViews, framesGroup, worldDirection } from './cameraViews';

const SLOPES = { vertical: 0.5, horizontal: 0.3 };
const LAST_UNITS = 999;
const TOLERANCE = 1e-6;

function fakeCanvas(): HTMLElement {
  const root = new EventTarget();
  return Object.assign(new EventTarget(), {
    style: {},
    ownerDocument: root,
    getRootNode: () => root,
  }) as unknown as HTMLElement;
}

function anchorAt(units: number): Vector3 {
  const dive = diveAt(units);
  return new Vector3(dive.x, -dive.depthM, dive.z);
}

function sourceAt(units: number) {
  const dive = diveAt(units);
  const centre = anchorAt(units);
  return {
    headingRad: () => dive.headingRad,
    depthM: () => dive.depthM,
    anchor: () => centre.clone(),
    box: (id: keyof typeof REGION_SPECS) => regionFromSpec(REGION_SPECS[id]).translate(centre),
  };
}

describe('camera views', () => {
  it('builds a pose for every view at the surface and at depth', () => {
    for (const units of [100, MOMENTS.deepest, 990]) {
      const views = createCameraViews(sourceAt(units));
      CAMERA_VIEW_IDS.forEach((id) => {
        const pose = views[id].pose(SLOPES);
        expect(pose).not.toBeNull();
        expect(Number.isFinite(pose?.position.length())).toBe(true);
      });
    }
  });

  it('brings the family into the view from below only near the surface', () => {
    expect(framesGroup('below', 300)).toBe(false);
    expect(framesGroup('below', 20)).toBe(true);
    expect(framesGroup('hunt', 20)).toBe(false);
  });

  it('turns the side direction with her heading', () => {
    const side = worldDirection([0, 0, -1], 0);
    expect(side.z).toBeCloseTo(-1);
    const turned = worldDirection([0, 0, -1], Math.PI / 2);
    expect(turned.x).toBeCloseTo(1);
  });

  it('follows through the loop wrap without a swing', () => {
    const rig = new CameraRig(fakeCanvas());
    rig.setViewport({ width: 400, height: 800, safe: NO_SAFE_AREA });
    rig.setBounds(new Box3(new Vector3(-50, -50, -50), new Vector3(50, 50, 50)), -Infinity);
    const anchor = new Object3D();
    anchor.position.copy(anchorAt(LAST_UNITS));
    anchor.updateMatrixWorld(true);
    const views = createCameraViews(sourceAt(LAST_UNITS));
    const pose = views.surface.pose(SLOPES);
    if (!pose) throw new Error('No pose');
    rig.follow(anchor, 'heading');
    rig.jumpTo(pose);
    const offset = () => rig.camera.position.clone().sub(anchor.position);
    const before = offset();
    const target = () => rig.controls.target.clone().sub(anchor.position);
    const targetBefore = target();
    anchor.position.copy(anchorAt(0));
    anchor.updateMatrixWorld(true);
    rig.update(1 / 60);
    expect(offset().distanceTo(before)).toBeLessThan(TOLERANCE * 1e3);
    expect(target().distanceTo(targetBefore)).toBeLessThan(TOLERANCE * 1e3);
    expect(anchorAt(LAST_UNITS).distanceTo(anchorAt(0))).toBeGreaterThan(1000);
    expect(rig.camera).toBeInstanceOf(PerspectiveCamera);
    expect(unitsAtSeconds(0)).toBe(0);
  });
});
