import { Line3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA_VIEW_IDS } from '../ids';
import type { CameraView } from '../ids';
import { BIG_RADIATOR, MODULES, SHIPS, SIDES, TRUSS, sideSign, toScene } from '../model';
import { viewPose } from './cameraViews';
import type { Screen } from './cameraViews';
import { glidePath } from './glide';

const SLOPES = { vertical: 0.29, horizontal: 0.255 };
const STEPS = 200;
const CLEARANCE_M = 0.5;

const HULLS = Object.entries({ ...MODULES, ...SHIPS }).map(([id, { from, to, diameter }]) => ({
  id,
  axis: new Line3(new Vector3(...toScene(from)), new Vector3(...toScene(to))),
  radius: diameter / 2,
}));

function hitBy({ x, y, z }: Vector3): string | undefined {
  const point = new Vector3(x, y, z);
  const nearest = new Vector3();
  const hull = HULLS.find(({ axis, radius }) => {
    axis.closestPointToPoint(point, true, nearest);
    return nearest.distanceTo(point) < radius + CLEARANCE_M;
  });
  if (hull) return hull.id;
  const { halfWidth, halfHeight, outerPower } = TRUSS;
  if (Math.abs(x) < halfWidth && Math.abs(y) < halfHeight && Math.abs(z) < outerPower.to)
    return 'truss';
  const [hinge, height] = toScene(BIG_RADIATOR.axis);
  const half = (BIG_RADIATOR.perSide * BIG_RADIATOR.width) / 2;
  const overPack = SIDES.some(
    (side) => Math.abs(z - sideSign(side) * BIG_RADIATOR.packY) < half + CLEARANCE_M,
  );
  const isAtPanels =
    Math.abs(y - height) < CLEARANCE_M && x < hinge && x > hinge - BIG_RADIATOR.length;
  return overPack && isAtPanels ? 'radiators' : undefined;
}

function hits(from: CameraView, to: CameraView, screen: Screen): string[] {
  const path = glidePath(viewPose(from, screen, SLOPES), viewPose(to, screen, SLOPES));
  const found = new Set<string>();
  for (let step = 0; step <= STEPS; step += 1) {
    const hit = hitBy(path(step / STEPS).position);
    if (hit) found.add(`${from} to ${to}: ${hit}`);
  }
  return [...found];
}

describe('camera glide routes', () => {
  it.each(['desktop', 'phone'] as const)('fly round the station on a %s', (screen) => {
    const found = CAMERA_VIEW_IDS.flatMap((from) =>
      CAMERA_VIEW_IDS.flatMap((to) => hits(from, to, screen)),
    );
    expect(found).toEqual([]);
  });
});
