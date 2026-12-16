import { describe, expect, it } from 'vitest';
import type { VehicleReading } from '../ids';
import { armsAt } from './arms';
import { ARMS, BOOSTER, CARRIAGE, MOUNT, SHIP, TOWER, armFootprint } from './layout';
import type { PlanPoint } from './layout';
import { CYCLE_SECONDS, MOMENTS, ORBIT, ORBIT_END_S, PHASE_RANGES } from './phases';
import { runAt } from './run';

const STEP = 0.01;
const CLEARANCE_M = 0.4;
const RUNS = [
  { vehicle: 'booster', start: 0, end: ORBIT.start },
  { vehicle: 'ship', start: ORBIT_END_S, end: CYCLE_SECONDS },
] as const;

function samples(start: number, end: number): number[] {
  const count = Math.round((end - start) / STEP);
  return Array.from({ length: count }, (_, index) => start + index * STEP);
}

function axisXAt(vehicle: VehicleReading, height: number): number {
  const [x, y] = vehicle.catchCentre;
  return x - (height - y) * Math.tan(vehicle.tilt);
}

function baseHeight(vehicle: VehicleReading): number {
  const catchHeight = vehicle.id === 'booster' ? BOOSTER.catchHeight : SHIP.catchHeight;
  return vehicle.catchCentre[1] - catchHeight * Math.cos(vehicle.tilt);
}

function distanceToSegment(point: PlanPoint, from: PlanPoint, to: PlanPoint): number {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const share = Math.min(
    1,
    Math.max(0, ((point[0] - from[0]) * dx + (point[1] - from[1]) * dz) / (dx * dx + dz * dz)),
  );
  return Math.hypot(point[0] - from[0] - share * dx, point[1] - from[1] - share * dz);
}

function distanceToArm(point: PlanPoint, footprint: readonly PlanPoint[]): number {
  return Math.min(
    ...footprint.map((corner, index) =>
      distanceToSegment(point, corner, footprint[(index + 1) % footprint.length]),
    ),
  );
}

function reachAt(vehicle: VehicleReading, height: number): number {
  const above = height - baseHeight(vehicle);
  if (vehicle.id === 'ship' && above >= SHIP.aftFlaps.bottom && above <= SHIP.aftFlaps.top)
    return SHIP.radius + SHIP.aftFlaps.stowedReach;
  return vehicle.id === 'booster' ? BOOSTER.radius : SHIP.radius;
}

function upright(vehicle: VehicleReading): boolean {
  return Math.abs(vehicle.tilt) < Math.PI / 4;
}

describe('catch geometry', () => {
  it('lands the catch points on the beam tops at contact', () => {
    [MOMENTS.caught, MOMENTS.shipCaught].forEach((moment) => {
      const { vehicle, arms } = runAt(moment);
      expect(vehicle.catchCentre[0]).toBeCloseTo(0, 9);
      expect(vehicle.catchCentre[1]).toBeCloseTo(arms.beamTop - arms.sled, 9);
      expect(vehicle.heightAboveArms).toBe(0);
      expect(arms.open).toBe(0);
      expect(runAt(moment - 0.5).vehicle.heightAboveArms).toBeGreaterThan(0);
    });
  });

  it('keeps the settled catch points on the sleds while hanging', () => {
    samples(MOMENTS.caught, ORBIT.start).forEach((phase) => {
      const { vehicle, arms } = runAt(phase);
      expect(vehicle.catchCentre[1]).toBeCloseTo(arms.beamTop - arms.sled, 9);
    });
  });

  it('keeps fins and flaps above the arms through the closing sweep', () => {
    [MOMENTS.armsClose, MOMENTS.shipArmsClose].forEach((start) =>
      samples(start, start + 8).forEach((phase) => {
        const { vehicle, arms } = runAt(phase);
        const lowest =
          vehicle.id === 'booster'
            ? BOOSTER.finHinge - BOOSTER.finDepth / 2 - BOOSTER.catchHeight
            : SHIP.forwardFlaps.bottom - SHIP.catchHeight;
        expect(vehicle.catchCentre[1] + lowest - arms.beamTop).toBeGreaterThan(0.8);
      }),
    );
  });

  it('never touches an arm with the hull or the stowed aft flaps', () => {
    RUNS.forEach(({ start, end }) =>
      samples(start, end).forEach((phase) => {
        const { vehicle } = runAt(phase);
        const arms = armsAt(phase);
        if (!upright(vehicle)) return;
        [arms.beamTop - ARMS.depth, arms.beamTop - ARMS.depth / 2, arms.beamTop - STEP].forEach(
          (height) => {
            if (height < baseHeight(vehicle)) return;
            const point: PlanPoint = [axisXAt(vehicle, height), 0];
            const clearance = Math.min(
              distanceToArm(point, armFootprint(arms.open, 1)),
              distanceToArm(point, armFootprint(arms.open, -1)),
            );
            expect(clearance - reachAt(vehicle, height)).toBeGreaterThan(CLEARANCE_M);
          },
        );
      }),
    );
  });

  it('never touches the launch mount, the carriage or the tower', () => {
    RUNS.forEach(({ start, end }) =>
      samples(start, end).forEach((phase) => {
        const { vehicle } = runAt(phase);
        if (!upright(vehicle)) return;
        const radius = vehicle.id === 'booster' ? BOOSTER.radius : SHIP.radius;
        const top = baseHeight(vehicle) + (vehicle.id === 'booster' ? BOOSTER.height : SHIP.height);
        expect(baseHeight(vehicle) - MOUNT.deckTop).toBeGreaterThan(7);
        [baseHeight(vehicle), top].forEach((height) =>
          expect(axisXAt(vehicle, height) - radius).toBeGreaterThan(
            TOWER.frontX + CARRIAGE.depth + 10,
          ),
        );
      }),
    );
  });
});

describe('readouts along the run', () => {
  it('change height, speed and time to catch smoothly within each run', () => {
    RUNS.forEach(({ start, end }) => {
      const readings = samples(start, end).map((phase) => runAt(phase).vehicle);
      readings.slice(1).forEach((reading, index) => {
        const before = readings[index];
        expect(Math.abs(reading.heightAboveArms - before.heightAboveArms)).toBeLessThan(
          Math.max(reading.speed, before.speed) * STEP * 1.05 + 1e-6,
        );
        expect(Math.abs(reading.speed - before.speed)).toBeLessThan(70 * STEP);
        expect(Math.abs(reading.timeToCatch - before.timeToCatch)).toBeLessThanOrEqual(STEP + 1e-9);
      });
    });
  });

  it('counts the engines lit phase by phase', () => {
    const middle = (id: keyof typeof PHASE_RANGES) =>
      runAt((PHASE_RANGES[id].start + PHASE_RANGES[id].end) / 2).vehicle.enginesLit;
    expect(
      (
        [
          'fall',
          'brake',
          'trim',
          'steer',
          'hang',
          'bellyFlop',
          'flip',
          'approach',
          'shipHang',
        ] as const
      ).map(middle),
    ).toEqual([0, 13, 5, 3, 0, 0, 3, 2, 0]);
  });

  it('falls from about 23 km and reads hours in orbit', () => {
    const start = runAt(0);
    expect(start.vehicle.heightAboveArms / 1000).toBeCloseTo(23, 0);
    expect(runAt(69.5).inOrbit).toBe(true);
    expect(runAt(69.5).vehicle.visible).toBe(false);
    expect(runAt(69.5).vehicle.timeToCatch).toBeGreaterThan(3600);
  });

  it('leaves the booster on closed arms as the orbit begins and shows the ship before it ends', () => {
    const leaving = runAt(ORBIT.start + 0.9);
    expect(leaving.vehicle).toMatchObject({ id: 'booster', visible: true, caught: true });
    expect(leaving.arms.open).toBe(0);
    expect(leaving.vehicle.catchCentre).toEqual(runAt(ORBIT.start - 0.1).vehicle.catchCentre);
    expect(runAt(ORBIT_END_S - 0.9).vehicle).toMatchObject({ id: 'ship', visible: true });
  });
});
