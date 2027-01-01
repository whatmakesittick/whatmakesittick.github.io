import type { Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CameraPose } from '@core/scene/frameBox';
import type { ViewportSize } from '@core/scene/lens';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { createSceneTextures } from '@core/scene/textures';
import { CAMERA_VIEW_IDS, LOOK_IDS } from '../ids';
import type { AssemblyState, CameraView, LookId } from '../ids';
import {
  DEPTH_RANGE,
  OPENING,
  RIDE_TOTAL_S,
  assemblyStateOf,
  depthOf,
  followsPipe,
} from '../model';
import type { Assembly } from './assembly';
import { CameraGlide } from './cameraGlide';
import { viewPose } from './cameraViews';
import { glideSeconds } from './controller';
import { Ride } from './ride';
import { DESKTOP, PHONE_EXPANDED, PHONE_PAGE, STEADY, slopesOf } from './stages.testkit';
import { composeVolcano } from './volcanoAssembly';

type Stand = readonly [view: CameraView, look: LookId];

const FRAME_S = 1 / 30;
const FOUNTAIN_M = 390;
const DEEPEST_M = depthOf(DEPTH_RANGE.min);
const SETTLING_S = 3;
const LENS_CLEAR = 0.14;
const STAGES = [
  ['a phone', PHONE_PAGE],
  ['an expanded phone', PHONE_EXPANDED],
  ['a desktop', DESKTOP],
] as const;
const DEEP: AssemblyState = assemblyStateOf({ ...OPENING, preset: 'gas', depthM: DEEPEST_M }, 55);
const STANDS: readonly Stand[] = CAMERA_VIEW_IDS.flatMap((view) =>
  LOOK_IDS.filter((look) => look === 'cut' || !followsPipe(view)).map(
    (look) => [view, look] as const,
  ),
);

let assembly: Assembly;

function show([view, look]: Stand): void {
  assembly.setState({ ...DEEP, view, look });
}

function poseOf([view, look]: Stand, size: ViewportSize): CameraPose {
  return viewPose({ ...DEEP, view, look }, assembly.region(view, 'wide'), slopesOf(size));
}

function above({ x, y, z }: Vector3): number {
  return y - assembly.landAt(x, z, 0);
}

function secondsOf([fromView, fromLook]: Stand, [view, look]: Stand): number {
  return glideSeconds({ view: fromView, look: fromLook }, { view, look }, false);
}

function lowestOnTheWay(from: Stand, to: Stand, size: ViewportSize): number {
  show(from);
  assembly.update(SETTLING_S, 1);
  show(to);
  const goal = poseOf(to, size);
  const glide = new CameraGlide(poseOf(from, size), secondsOf(from, to));
  glide.riseOver(goal, assembly.landAt);
  let lowest = above(glide.towards(goal, 0).position);
  while (!glide.arrived) {
    assembly.update(FRAME_S, 1);
    lowest = Math.min(lowest, above(glide.towards(goal, FRAME_S).position));
  }
  return lowest;
}

beforeAll(() => {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software: true,
    small: true,
    stillness: false,
    film: STEADY,
  };
  assembly = runNow(composeVolcano(resources, DEEP));
});

afterAll(() => assembly.dispose());

describe('the paths of the camera', () => {
  it.each(STAGES)('stay out of the ground between all views on %s', (_name, size) => {
    const buried = STANDS.flatMap((from) =>
      STANDS.filter((to) => to !== from).flatMap((to) => {
        const lowest = lowestOnTheWay(from, to, size);
        return lowest < LENS_CLEAR ? [`${from.join(' ')} to ${to.join(' ')}: ${lowest}`] : [];
      }),
    );
    expect(buried).toEqual([]);
  });

  it.each(STAGES)('land from every moment of the ride on %s', (_name, size) => {
    const landings: readonly Stand[] = [
      ['depths', 'cut'],
      ['pipe', 'cut'],
      ['fountain', 'whole'],
    ];
    const buried = landings.flatMap((to) => {
      show(to);
      assembly.update(SETTLING_S, 1);
      const goal = poseOf(to, size);
      return [0, 0.5, 0.7, 1].flatMap((share) => {
        const ride = new Ride();
        ride.advance(share * RIDE_TOTAL_S);
        const glide = new CameraGlide(ride.pose(FOUNTAIN_M), 1);
        glide.riseOver(goal, assembly.landAt);
        let lowest = above(glide.towards(goal, FRAME_S).position);
        while (!glide.arrived)
          lowest = Math.min(lowest, above(glide.towards(goal, FRAME_S).position));
        return lowest < 0 ? [`${to.join(' ')} from ${share}: ${lowest}`] : [];
      });
    });
    expect(buried).toEqual([]);
  });
});
