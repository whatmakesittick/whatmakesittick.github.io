import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { framingSlopes, lensSlope } from '@core/scene/lens';
import type { CameraView, VehicleId } from '../ids';
import {
  CYCLE_SECONDS,
  MIN_CAMERA_HEIGHT_M,
  MOMENTS,
  PHASE_RANGES,
  VEHICLE_HEIGHT,
  inOrbit,
  runAt,
} from '../model';
import { PRESETS } from '../state';
import {
  CHASE_VIEWS,
  FIXED_VIEWS,
  VIEW_DISTANCE,
  chaseDistance,
  chasePose,
  fixedPose,
  stageAnchor,
} from './cameraViews';
import type { ChaseView, FixedView, Subject } from './cameraViews';
import { chaseTargetAt } from './follow';
import { vehicleAxisPoint } from './pose';

const FOLLOW_STEP = 0.5;
const HULL_SHARES = Array.from({ length: 21 }, (_, index) => index / 20);
const FOV_SLOPE = lensSlope(32);
const DOCK_PX = 145;
const GAUGE_PX = 196;
const STAGES = {
  desktop: { width: 834, height: 900, safe: { top: 0, right: GAUGE_PX, bottom: DOCK_PX, left: 0 } },
  laptop: { width: 741, height: 720, safe: { top: 0, right: GAUGE_PX, bottom: DOCK_PX, left: 0 } },
  wide: { width: 1113, height: 1080, safe: { top: 0, right: GAUGE_PX, bottom: DOCK_PX, left: 0 } },
  phone: { width: 390, height: 421, safe: { top: 0, right: 10, bottom: 95, left: 0 } },
} as const;
const CHASED: Readonly<Record<ChaseView, VehicleId>> = {
  fallChase: 'booster',
  burnChase: 'booster',
  bayLow: 'booster',
  flipChase: 'ship',
};
const TOWER_KEEP_OUT = new Box3(new Vector3(-34, 0, -8), new Vector3(-18, 151, 8));
const CUT = { from: PHASE_RANGES.hang.start, to: PHASE_RANGES.bellyFlop.end, step: 0.02 };

const ARMS_SWEEP = new Box3(new Vector3(-26, 84, -27), new Vector3(8, 92, 27));

function startOf(view: CameraView): number {
  const preset = Object.values(PRESETS).find((candidate) => candidate.camera === view);
  return preset?.startAt ?? PHASE_RANGES.brake.start;
}

function subjectAt(phase: number): Subject {
  const { vehicle, arms } = runAt(phase);
  return { chase: chaseTargetAt(phase, vehicle), beamTop: arms.beamTop };
}

describe('starship catch camera views', () => {
  Object.entries(STAGES).forEach(([name, stage]) => {
    const slopes = framingSlopes(stage, FOV_SLOPE);

    it(`fits every view inside its zoom limits on the ${name} stage`, () => {
      (Object.keys(FIXED_VIEWS) as FixedView[]).forEach((view) => {
        const pose = fixedPose(FIXED_VIEWS[view], slopes, subjectAt(MOMENTS.caught));
        const distance = pose.position.distanceTo(pose.target);
        expect(distance, view).toBeLessThan(VIEW_DISTANCE[view].max);
        expect(distance, view).toBeGreaterThan(VIEW_DISTANCE[view].min);
      });
      (Object.keys(CHASE_VIEWS) as ChaseView[]).forEach((view) => {
        const distance = chaseDistance(CHASE_VIEWS[view], VEHICLE_HEIGHT[CHASED[view]], slopes);
        expect(distance, view).toBeLessThan(VIEW_DISTANCE[view].max);
        expect(distance, view).toBeGreaterThan(VIEW_DISTANCE[view].min);
      });
    });
  });

  it('keeps every chase camera clear of the tower through the cut to the ship', () => {
    const slopes = framingSlopes(STAGES.desktop, FOV_SLOPE);
    (Object.keys(CHASE_VIEWS) as ChaseView[]).forEach((view) => {
      const start = startOf(view);
      const framed = chasePose(
        chaseTargetAt(start, runAt(start).vehicle),
        CHASE_VIEWS[view],
        slopes,
      );
      const offset = framed.position.clone().sub(framed.target);
      for (let phase = CUT.from; phase <= CUT.to; phase += CUT.step) {
        const target = new Vector3(...chaseTargetAt(phase, runAt(phase).vehicle).position);
        expect(TOWER_KEEP_OUT.containsPoint(target.add(offset)), `${view} at ${phase}`).toBe(false);
      }
    });
  });

  it('opens every chase view at its own angle, with no lift off the ground', () => {
    Object.values(STAGES).forEach((stage) => {
      const slopes = framingSlopes(stage, FOV_SLOPE);
      (Object.keys(CHASE_VIEWS) as ChaseView[]).forEach((view) => {
        const start = startOf(view);
        const { position, target } = chasePose(
          chaseTargetAt(start, runAt(start).vehicle),
          CHASE_VIEWS[view],
          slopes,
        );
        const offset = position.sub(target);
        const { bearing, elevation } = CHASE_VIEWS[view];
        expect(Math.atan2(offset.z, offset.x), view).toBeCloseTo(bearing, 6);
        expect(Math.asin(offset.y / offset.length()), view).toBeCloseTo(elevation, 6);
      });
    });
  });

  it('keeps every fixed camera above the ground and clear of the tower and the arms', () => {
    Object.values(STAGES).forEach((stage) => {
      const slopes = framingSlopes(stage, FOV_SLOPE);
      (Object.keys(FIXED_VIEWS) as FixedView[]).forEach((view) => {
        const { position } = fixedPose(FIXED_VIEWS[view], slopes, subjectAt(MOMENTS.caught));
        expect(position.y, view).toBeGreaterThanOrEqual(MIN_CAMERA_HEIGHT_M - 1e-6);
        expect(TOWER_KEEP_OUT.containsPoint(position), view).toBe(false);
        expect(ARMS_SWEEP.containsPoint(position), view).toBe(false);
      });
    });
  });

  it('keeps the flying vehicle in the picture in every fixed view, from start to end', () => {
    Object.entries(STAGES).forEach(([name, stage]) => {
      const slopes = framingSlopes(stage, FOV_SLOPE);
      (Object.keys(FIXED_VIEWS) as FixedView[]).forEach((view) => {
        const spec = FIXED_VIEWS[view];
        for (let phase = 0; phase <= CYCLE_SECONDS; phase += FOLLOW_STEP) {
          if (inOrbit(phase)) continue;
          const subject = subjectAt(phase);
          const pose = fixedPose(spec, slopes, subject);
          const camera = new PerspectiveCamera(32, 1, 1, 5000);
          camera.position.copy(pose.position);
          camera.lookAt(pose.target);
          camera.updateMatrixWorld();
          const { vehicle } = runAt(phase);
          const inPicture = HULL_SHARES.some((share) => {
            const above = share * VEHICLE_HEIGHT[vehicle.id];
            const seen = new Vector3(...vehicleAxisPoint(vehicle, above)).applyMatrix4(
              camera.matrixWorldInverse,
            );
            return (
              Math.abs(seen.x / seen.z) < slopes.horizontal &&
              Math.abs(seen.y / seen.z) < slopes.vertical
            );
          });
          expect(inPicture, `${view} on ${name} at ${phase}`).toBe(true);
        }
      });
    });
  });

  it('holds the wide views still through both catches', () => {
    [MOMENTS.armsClose, MOMENTS.caught, MOMENTS.shipArmsClose, MOMENTS.shipCaught].forEach(
      (phase) => {
        expect(stageAnchor(FIXED_VIEWS.towerWide, subjectAt(phase)).length()).toBe(0);
        expect(stageAnchor(FIXED_VIEWS.armsWide, subjectAt(phase)).length()).toBe(0);
      },
    );
  });
});
