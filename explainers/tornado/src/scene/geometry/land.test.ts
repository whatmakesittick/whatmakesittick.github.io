import { describe, expect, it } from 'vitest';
import { FLAT, landGeometry, landOf } from './land';
import type { HeightGrids } from './land';
import {
  HIGHWAY_AT,
  HOUSE_AT,
  OPENING,
  REST_UNITS,
  RIDE_TOTAL_S,
  ROADSIDE_AT,
  TRUCK_AT,
  assemblyStateOf,
  glideAt,
  landCeilingM,
  planGlide,
  ridePose,
  viewPose,
} from '../../model';
import { EVERY_STAGE, seenIn, slopesOf } from '../../model/stages.testkit';
import { CAMERA_VIEW_IDS } from '../../ids';
import type { Pose } from '../../ids';
import { loadGrids } from './prairie';
import { besideRoad, roadX } from './road';

const LEAST_EYE_M = 1.45;
const YARD_M = 14;
const CHECKS = 120;
const shares = Array.from({ length: CHECKS + 1 }, (_, check) => check / CHECKS);

describe('landOf', () => {
  const slope: HeightGrids = {
    ...FLAT,
    near: { side: 2, heights: Float32Array.from([0, 100, 0, 100]) },
  };

  it('reads rows from north to south and columns from west to east', () => {
    const landAt = landOf(slope);
    expect(landAt(1000, -2500)).toBeCloseTo(75, 3);
    expect(landAt(-1900, 900)).toBeCloseTo(2.5, 3);
  });

  it('lets the near land run out into the far land', () => {
    expect(landOf(slope)(4000, 0)).toBe(0);
  });

  it('carries the real hills with the tornado at their level', async () => {
    const landAt = landOf(await loadGrids());
    expect(Math.abs(landAt(0, 0))).toBeLessThan(6);
    expect(landAt(0, 1000)).toBeGreaterThan(10);
    expect(landAt(0, -2500)).toBeLessThan(-40);
  });

  it('lays the road level from edge to edge', async () => {
    const landAt = landOf(await loadGrids());
    const [west, east] = [-4, 4].map((off) => landAt(...besideRoad(1500, off)));
    expect(west).toBeCloseTo(east, 1);
  });
});

describe('the land under the cameras', async () => {
  const landAt = landOf(await loadGrids());
  const overLand = ({ position: [x, y, z] }: Pose) => y - landAt(x, z);
  const lowest = (poses: readonly Pose[]) => Math.min(...poses.map(overLand));

  it('stays under the ceiling that the cameras count on', () => {
    for (let away = 50; away < 90_000; away *= 1.15)
      for (let turn = 0; turn < 2 * Math.PI; turn += 0.1) {
        const [x, z] = [Math.cos(turn) * away, Math.sin(turn) * away];
        expect(landAt(x, z), `${Math.round(x)}, ${Math.round(z)}`).toBeLessThan(landCeilingM(x, z));
      }
  });

  it('has the truck, the highway and the place to stand on the road', () => {
    [TRUCK_AT, HIGHWAY_AT, ROADSIDE_AT].forEach(([x, z]) =>
      expect(Math.abs(x - roadX(z))).toBeLessThan(8),
    );
  });

  it('is level in the yard of the house', () => {
    const [x, z] = HOUSE_AT;
    const middle = landAt(x, z);
    for (let turn = 0; turn < 2 * Math.PI; turn += 0.3)
      expect(landAt(x + YARD_M * Math.cos(turn), z + YARD_M * Math.sin(turn))).toBeCloseTo(
        middle,
        2,
      );
  });

  it.each(EVERY_STAGE)('stays below every view and every glide on %s', (_name, size) => {
    const slopes = slopesOf(size);
    const poses = CAMERA_VIEW_IDS.map((view) => viewPose(seenIn(view), slopes, landAt));
    expect(lowest(poses)).toBeGreaterThan(LEAST_EYE_M);
    poses.forEach((from) =>
      poses
        .filter((to) => to !== from)
        .forEach((to) => {
          const plan = planGlide(from, to, landAt);
          expect(lowest(shares.map((share) => glideAt(plan, to, share)))).toBeGreaterThan(
            LEAST_EYE_M,
          );
        }),
    );
    const scene = assemblyStateOf(OPENING, REST_UNITS.storm);
    const end = viewPose(scene, slopes, landAt);
    const ride = shares.map((share) => ridePose(share * RIDE_TOTAL_S, scene, end, landAt));
    expect(lowest(ride)).toBeGreaterThan(LEAST_EYE_M);
  });
});

describe('roadX', () => {
  it('runs from the south-west to the north-north-east past the tornado', () => {
    expect(roadX(2000)).toBeLessThan(-1000);
    expect(roadX(-2000)).toBeGreaterThan(300);
    expect(roadX(9000)).toBe(roadX(8000));
  });
});

describe('landGeometry', () => {
  it('spreads its rings from the feet to the horizon', () => {
    const places = landGeometry([5, 8]).getAttribute('position');
    expect(places.count).toBe(41);
    expect(places.getX(1)).toBeCloseTo(0.8);
    expect(places.getX(33)).toBeCloseTo(170_000, 0);
  });
});
