import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { frameBox } from '@core/scene/frameBox';
import { framingSlopes, lensSlope } from '@core/scene/lens';
import type { FramingSlopes } from '@core/scene/lens';
import { regionFromSpec } from '@core/scene/regions';
import type { CameraView, VehicleId } from '../ids';
import { CATCH, PHASE_RANGES, REGION_SPECS, VEHICLE_HEIGHT, catchPointSpec, runAt } from '../model';
import { PRESETS } from '../state';
import { CHASE_VIEWS, REGION_VIEWS, VIEW_DISTANCE, chaseDistance, chasePose } from './cameraViews';
import type { ChaseView, RegionView } from './cameraViews';
import { chaseTargetAt } from './follow';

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

function regionOf(view: RegionView): Box3 {
  const { region } = REGION_VIEWS[view];
  if (region === 'catchPoint') return regionFromSpec(catchPointSpec(CATCH.boosterBeamTop));
  if (region === 'vehicle' || region === 'site') throw new Error(`No fixed box for ${region}`);
  return regionFromSpec(REGION_SPECS[region]);
}

function framedDistance(view: RegionView, slopes: FramingSlopes): number {
  const spec = REGION_VIEWS[view];
  const direction = new Vector3(...(spec.direction as readonly [number, number, number]));
  const pose = frameBox(regionOf(view), direction.normalize(), slopes, spec.margin);
  return pose.position.distanceTo(pose.target);
}

function startOf(view: CameraView): number {
  const preset = Object.values(PRESETS).find((candidate) => candidate.camera === view);
  return preset?.startAt ?? PHASE_RANGES.brake.start;
}

describe('starship catch camera views', () => {
  Object.entries(STAGES).forEach(([name, stage]) => {
    const slopes = framingSlopes(stage, FOV_SLOPE);

    it(`fits every view inside its zoom limits on the ${name} stage`, () => {
      (Object.keys(REGION_VIEWS) as RegionView[]).forEach((view) => {
        const distance = framedDistance(view, slopes);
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
});
