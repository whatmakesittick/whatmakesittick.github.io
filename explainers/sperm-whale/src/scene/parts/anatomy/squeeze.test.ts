import { beforeAll, describe, expect, it } from 'vitest';
import type { WhaleMeshSet } from '../whale/meshData';
import { loadAnatomyMesh } from './loadAnatomyMesh';
import {
  alongProfile,
  createRibRig,
  foldRibs,
  LUNG_FLOOR,
  lungScale,
  lungShift,
  pairFold,
  ribWidth,
  sternalProfile,
} from './squeeze';

const AXES = 3;
const SURFACE_SHARE = 1;
const DEPTH_100_SHARE = 0.09;
const DEPTH_850_SHARE = 0.012;
const NARROWING = 0.75;
const NARROWING_TOLERANCE = 0.05;
const HEAD_DRIFT_M = 0.05;

describe('lung squeeze', () => {
  it('scales by the cube root of the air share with a floor', () => {
    expect(lungScale(SURFACE_SHARE)).toBe(1);
    expect(lungScale(DEPTH_100_SHARE)).toBeCloseTo(Math.cbrt(DEPTH_100_SHARE), 6);
    expect(lungScale(DEPTH_850_SHARE)).toBeCloseTo(Math.cbrt(DEPTH_850_SHARE), 6);
    expect(lungScale(0)).toBe(LUNG_FLOOR);
    expect(lungScale(-1)).toBe(LUNG_FLOOR);
    expect(lungScale(2)).toBe(1);
  });

  it('pulls each lung toward its own airway pivot', () => {
    const rest = Float32Array.from([-1, 2, -1, 1, 2, 1]);
    const pivots = { left: [0, 0, -0.5], right: [0, 0, 0.5] };
    const out = new Float32Array(rest.length);
    lungShift(rest, pivots, 0.5, out);
    expect(Array.from(out)).toEqual([0.5, -1, 0.25, -0.5, -1, -0.25]);
    lungShift(rest, pivots, 1, out);
    expect(Array.from(out).every((value) => value === 0)).toBe(true);
  });
});

describe('rib fold', () => {
  let mesh: WhaleMeshSet;

  beforeAll(async () => {
    mesh = await loadAnatomyMesh();
  });

  it('bows the sternal pair without moving the sternum and folds the hind pairs most', () => {
    expect(sternalProfile(0)).toBe(0);
    expect(sternalProfile(1)).toBeCloseTo(0, 6);
    expect(sternalProfile(0.5)).toBe(1);
    expect(pairFold(10, 10).inward).toBe(1);
    expect(pairFold(4, 10).inward).toBeLessThan(pairFold(8, 10).inward);
    expect(alongProfile(0)).toBeLessThan(alongProfile(1));
    expect(alongProfile(1)).toBe(1);
  });

  it('leaves the ribs alone when open', () => {
    const ribs = mesh.parts.ribs;
    const rig = createRibRig(ribs.positions, ribs.normals, ribs.regions);
    const shift = new Float32Array(ribs.positions.length).fill(1);
    const bend = new Float32Array(ribs.positions.length).fill(1);
    foldRibs(rig, 0, shift, bend);
    expect(shift.every((value) => value === 0)).toBe(true);
    expect(bend.every((value) => value === 0)).toBe(true);
  });

  it('narrows the ribcage by about a quarter when folded', () => {
    const ribs = mesh.parts.ribs;
    const rig = createRibRig(ribs.positions, ribs.normals, ribs.regions);
    const shift = new Float32Array(ribs.positions.length);
    const bend = new Float32Array(ribs.positions.length);
    foldRibs(rig, 1, shift, bend);
    const ratio = ribWidth(ribs.positions, shift) / ribWidth(ribs.positions);
    expect(Math.abs(ratio - NARROWING)).toBeLessThan(NARROWING_TOLERANCE);
  });

  it('folds back and keeps the rib heads on the spine', () => {
    const ribs = mesh.parts.ribs;
    const rig = createRibRig(ribs.positions, ribs.normals, ribs.regions);
    const shift = new Float32Array(ribs.positions.length);
    const bend = new Float32Array(ribs.positions.length);
    foldRibs(rig, 1, shift, bend);
    let back = 0;
    let headDrift = 0;
    for (let v = 0; v < rig.pair.length; v++) {
      back += shift[v * AXES];
      if (rig.along[v] === 0)
        headDrift = Math.max(
          headDrift,
          Math.hypot(shift[v * AXES], shift[v * AXES + 1], shift[v * AXES + 2]),
        );
    }
    expect(back).toBeLessThan(0);
    expect(headDrift).toBeLessThan(HEAD_DRIFT_M);
  });
});
