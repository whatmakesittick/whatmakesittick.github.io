import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FULL_TURN, easeInOutCubic } from '@core/math';
import { applyLens, lensSlope } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import { MONTH_IDS } from '../ids';
import type { AssemblyState, CameraView, Inputs } from '../ids';
import {
  MOON_RADIUS,
  OPENING,
  STANDPOINT,
  assemblyStateOf,
  atAngle,
  drawnDistance,
  pathHeight,
} from '../model';
import { CameraGlide } from '@core/scene/cameraGlide';
import { FIELD_DEG, areaOf, isSmall, poseOf } from './framing';
import type { ViewPose } from './framing';
import { azel, moonOnStage, vectorOf } from './stage';
import { DESKTOP, EVERY_STAGE, LAPTOP, PHONE_PAGE } from '@core/scene/stages.testkit';

type Change = Partial<Inputs>;

const TOLERANCE_PX = 1;
const SKY_M = 100_000;
const SUN_DEG = 0.27;
const EARTH_AIR = 1.01;
const GLIDE_STEPS = 24;

const STATES: Readonly<Record<CameraView, readonly [Change, units: readonly number[]]>> = {
  shadow: [{}, [0, 14, 26, 50, 88, 100]],
  far: [{ distance: 'true' }, [0, 26, 50, 100]],
  months: [{ preset: 'months', event: 'may6' }, [0, 50, 100]],
  probe: [{ probeKm: 1000 }, [30, 50, 80]],
  spot: [{ preset: 'track' }, [12, 26, 50, 84]],
  place: [{ pinned: true, place: 'kyiv' }, [20, 40, 60]],
  globe: [{ preset: 'track' }, [2, 95]],
  horizon: [{ sight: 'ground' }, [0, 5, 26, 41, 50, 59, 80, 100]],
  floor: [{ sight: 'ground', gaze: 'floor' }, [22]],
  disc: [{ sight: 'sun', preset: 'discs' }, [10, 50, 90]],
  edge: [{ sight: 'sun', preset: 'corona' }, [33, 37, 62, 68]],
  crown: [{ sight: 'sun', preset: 'corona' }, [39.5, 50, 59.5]],
};

const VIEWS = Object.keys(STATES) as CameraView[];

function statesOf(view: CameraView): AssemblyState[] {
  const [change, units] = STATES[view];
  return units.map((unit) => assemblyStateOf({ ...OPENING, ...change }, unit));
}

function cameraFor({ position, target, zoom, near, far }: ViewPose, size: ViewportSize) {
  const camera = new PerspectiveCamera();
  applyLens(camera, size, lensSlope(FIELD_DEG));
  Object.assign(camera, { near, far, zoom });
  camera.updateProjectionMatrix();
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

function onStage(point: Vector3, pose: ViewPose, size: ViewportSize) {
  const { x, y, z } = point.clone().project(cameraFor(pose, size));
  const [across, down] = [((x + 1) / 2) * size.width, ((1 - y) / 2) * size.height];
  return { across, down, inFront: Math.abs(z) < 1 };
}

function isOnStage(point: Vector3, pose: ViewPose, size: ViewportSize): boolean {
  const { across, down, inFront } = onStage(point, pose, size);
  return inFront && across > 0 && across < size.width && down > 0 && down < size.height;
}

function expectClear(point: Vector3, state: AssemblyState, size: ViewportSize): void {
  const { width, height, safe } = size;
  const { across, down, inFront } = onStage(point, poseOf(state, areaOf(size)), size);
  expect(inFront).toBe(true);
  expect(across).toBeGreaterThan(safe.left - TOLERANCE_PX);
  expect(across).toBeLessThan(width - safe.right + TOLERANCE_PX);
  expect(down).toBeGreaterThan(safe.top - TOLERANCE_PX);
  expect(down).toBeLessThan(height - safe.bottom + TOLERANCE_PX);
}

function limbOf(centre: Vector3, radius: number, { position }: ViewPose): Vector3[] {
  const away = position.clone().sub(centre);
  const [distance, axis] = [away.length(), away.clone().normalize()];
  const side = new Vector3().crossVectors(axis, new Vector3(0, 1, 0)).normalize();
  const ring = Math.sqrt(1 - (radius / distance) ** 2) * radius;
  return Array.from({ length: 12 }, (_, step) =>
    centre
      .clone()
      .addScaledVector(axis, radius ** 2 / distance)
      .addScaledVector(side.clone().applyAxisAngle(axis, (step / 6) * Math.PI), ring),
  );
}

function spaceOf({ space }: AssemblyState) {
  if (!space) throw new Error('not in space');
  return space;
}

function inTheSky(azimuthDeg: number, altitudeDeg: number): Vector3 {
  const point = azel(azimuthDeg, altitudeDeg).multiplyScalar(SKY_M);
  return point.setY(point.y + STANDPOINT.eyeM);
}

describe('every view', () => {
  it.each(VIEWS)('%s is what the state asks for', (view) => {
    statesOf(view).forEach((state) => expect(state.view).toBe(view));
  });

  it.each(EVERY_STAGE)('has a finite pose outside the bodies on %s', (_name, size) => {
    VIEWS.flatMap(statesOf).forEach((state) => {
      const { position, target, zoom, near, far } = poseOf(state, areaOf(size));
      const distance = position.distanceTo(target);
      expect(Number.isFinite(distance + zoom)).toBe(true);
      expect(far).toBeGreaterThan(distance);
      if (!state.space) return;
      const moon = vectorOf(moonOnStage(state.space, state.view === 'far' ? 1 : 0));
      expect(position.length() - 1).toBeGreaterThan(near);
      expect(position.distanceTo(moon) - MOON_RADIUS).toBeGreaterThan(near);
    });
  });
});

describe('views from space', () => {
  it.each(EVERY_STAGE)('hold the whole Earth and the whole Moon on %s', (_name, size) => {
    (['shadow', 'far'] as const).flatMap(statesOf).forEach((state) => {
      const pose = poseOf(state, areaOf(size));
      const moon = vectorOf(moonOnStage(spaceOf(state), state.view === 'far' ? 1 : 0));
      limbOf(new Vector3(), EARTH_AIR, pose).forEach((point) => expectClear(point, state, size));
      limbOf(moon, MOON_RADIUS, pose).forEach((point) => expectClear(point, state, size));
    });
  });

  it.each(EVERY_STAGE)('keep the Earth almost as large all day on %s', (_name, size) => {
    const distances = statesOf('shadow').map((state) =>
      poseOf(state, areaOf(size)).position.length(),
    );
    expect(Math.min(...distances) / Math.max(...distances)).toBeGreaterThan(0.8);
  });

  it.each(EVERY_STAGE)(
    'lay the true distance across the stage in sunlight on %s',
    (_name, size) => {
      const { width, height, safe } = size;
      const room = Math.hypot(width - safe.left - safe.right, height - safe.top - safe.bottom);
      statesOf('far').forEach((state) => {
        const pose = poseOf(state, areaOf(size));
        const moon = vectorOf(moonOnStage(spaceOf(state), 1));
        const [here, there] = [new Vector3(), moon].map((point) => onStage(point, pose, size));
        const length = Math.hypot(there.across - here.across, there.down - here.down);
        expect(length / room).toBeGreaterThan(0.7);
        const away = pose.position.clone().sub(moon.clone().multiplyScalar(0.5)).normalize();
        expect(away.z).toBeGreaterThan(0);
        expect(away.z).toBeLessThan(0.5);
      });
    },
  );

  it.each(EVERY_STAGE)(
    'never lose both bodies on the way to the true distance on %s',
    (_name, size) => {
      const area = areaOf(size);
      [14, 26, 50, 80].forEach((unit) => {
        const [near, far] = [OPENING, { ...OPENING, distance: 'true' } as const].map((inputs) =>
          assemblyStateOf(inputs, unit),
        );
        [
          { from: near, to: far, shareAt: (gone: number) => gone },
          { from: far, to: near, shareAt: (gone: number) => 1 - gone },
        ].forEach(({ from, to, shareAt }) => {
          const goal = poseOf(to, area);
          const glide = new CameraGlide(poseOf(from, area), goal, 1);
          for (let step = 1; step <= GLIDE_STEPS; step += 1) {
            const pose = { ...goal, ...glide.towards(goal, 1 / GLIDE_STEPS) };
            const share = easeInOutCubic(shareAt(step / GLIDE_STEPS));
            const moon = vectorOf(moonOnStage(spaceOf(to), share));
            expect([new Vector3(), moon].some((point) => isOnStage(point, pose, size))).toBe(true);
          }
        });
      });
    },
  );

  it.each(EVERY_STAGE)('hold the whole Earth for the marker on %s', (_name, size) => {
    (['probe', 'globe'] as const).flatMap(statesOf).forEach((state) => {
      const limb = limbOf(new Vector3(), EARTH_AIR, poseOf(state, areaOf(size)));
      limb.forEach((point) => expectClear(point, state, size));
    });
  });

  it('see the marker from the side it stands on', () => {
    statesOf('probe').forEach((state) => {
      const at = vectorOf(spaceOf(state).probe?.at ?? [0, 0, -1]);
      const { position } = poseOf(state, areaOf(PHONE_PAGE));
      expect(position.clone().sub(at).dot(at)).toBeGreaterThan(0);
    });
  });

  it.each(EVERY_STAGE)('hold the whole path of the Moon in every month on %s', (_name, size) => {
    MONTH_IDS.forEach((event) => {
      const state = assemblyStateOf({ ...OPENING, preset: 'months', event }, 50);
      const { moon, months } = spaceOf(state);
      const away = drawnDistance(moon.distance, 0);
      for (let turn = 0; turn < FULL_TURN; turn += FULL_TURN / 24) {
        const height = pathHeight(turn, months?.node ?? 0);
        const point = new Vector3(Math.sin(turn) * away, height, Math.cos(turn) * away);
        expectClear(point, state, size);
      }
    });
  });

  it.each(EVERY_STAGE)('follow the spot and the chosen place on %s', (_name, size) => {
    statesOf('spot').forEach((state) =>
      expectClear(vectorOf(spaceOf(state).spot?.at ?? [0, 0, 0]), state, size),
    );
    statesOf('place').forEach((state) =>
      expectClear(vectorOf(spaceOf(state).pin?.at ?? [0, 0, 0]), state, size),
    );
  });
});

describe('views from the ground', () => {
  it.each(EVERY_STAGE)('hold the Sun and the sea horizon all the time on %s', (_name, size) => {
    statesOf('horizon').forEach((state) => {
      const { altitudeDeg, azimuthDeg } = state.ground?.look ?? { altitudeDeg: 0, azimuthDeg: 0 };
      const half = SUN_DEG * STANDPOINT.sunEnlarged;
      expectClear(inTheSky(azimuthDeg, altitudeDeg + half), state, size);
      expectClear(inTheSky(azimuthDeg, altitudeDeg - half), state, size);
      expectClear(inTheSky(99, -0.2), state, size);
    });
  });

  it.each([PHONE_PAGE, LAPTOP, DESKTOP])('hold the lighthouse and Jebel Musa', (size) => {
    statesOf('horizon').forEach((state) => {
      expectClear(inTheSky(STANDPOINT.lighthouse.azimuthDeg, 0.5), state, size);
      expectClear(inTheSky(123, 2.2), state, size);
    });
  });
});

describe('pictures of the Sun', () => {
  it.each(EVERY_STAGE)('hold both discs or the whole corona on %s', (_name, size) => {
    (['disc', 'crown'] as const).flatMap(statesOf).forEach((state) =>
      [0, 90, 180, 270].forEach((turn) => {
        const [right, up] = atAngle((turn / 180) * Math.PI);
        expectClear(new Vector3(right, up, 0).multiplyScalar(1.4), state, size);
      }),
    );
  });

  it.each(EVERY_STAGE)('look at the edge where the light goes on %s', (_name, size) => {
    statesOf('edge').forEach((state) => {
      const contacts = state.sun?.contacts;
      const [right, up] = atAngle((state.unit < 50 ? contacts?.second : contacts?.third) ?? 0);
      expectClear(new Vector3(right, up, 0), state, size);
    });
  });
});

describe('isSmall', () => {
  it('is true for the stage on a phone and false for the wide ones', () => {
    expect([PHONE_PAGE, LAPTOP, DESKTOP].map(isSmall)).toEqual([true, false, false]);
  });
});
