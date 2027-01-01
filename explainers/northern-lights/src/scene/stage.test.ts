import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import {
  CHURCHILL,
  CROWN,
  FLARE,
  FLARE_KM,
  POLARIS,
  RANKIN,
  SIDEREAL_DEG,
  VEGA,
  siteAt,
} from '../model';
import type { Star } from '../model';
import {
  auroraPlace,
  azel,
  earthToGround,
  fieldToStage,
  radiiAt,
  siteOn,
  skyToGround,
  starOn,
} from './stage';

const EAST = new Vector3(1, 0, 0);

function lookOf(direction: Vector3): [azimuth: number, height: number] {
  const { x, y, z } = direction.clone().normalize();
  return [(toDegrees(Math.atan2(x, -z)) + 360) % 360, toDegrees(Math.asin(y))];
}

function expectLook(direction: Vector3, azimuth: number, height: number, within = 1): void {
  const [across, up] = lookOf(direction);
  expect(Math.abs(up - height)).toBeLessThan(within);
  expect(Math.abs(((across - azimuth + 540) % 360) - 180)).toBeLessThan(within * 2);
}

describe('the ground stage', () => {
  it('has north ahead, east on the right and the sky above', () => {
    expect(azel(0, 0).z).toBeCloseTo(-1);
    expect(azel(90, 0).distanceTo(EAST)).toBeCloseTo(0);
    const toGround = earthToGround(CHURCHILL);
    expect(siteOn(CHURCHILL).applyMatrix4(toGround).length()).toBeLessThan(0.01);
    expect(siteOn(CHURCHILL, radiiAt(1)).applyMatrix4(toGround).y).toBeCloseTo(1000, 1);
    expect(siteOn(RANKIN).applyMatrix4(toGround).z).toBeLessThan(-400_000);
    const eastern = { ...CHURCHILL, longitude: CHURCHILL.longitude + 1 };
    expect(siteOn(eastern).applyMatrix4(toGround).x).toBeGreaterThan(50_000);
  });

  it('shows the flare half way up in the north-north-east', () => {
    const flare = siteOn(FLARE, radiiAt(FLARE_KM)).applyMatrix4(earthToGround(CHURCHILL));
    expectLook(flare, 23, 51);
  });

  it.each<[string, Star, number, number]>([
    ['Polaris', POLARIS, 359, 59],
    ['Vega', VEGA, 27, 12],
    ['Dubhe', { rightAscensionDeg: 165.93, declinationDeg: 61.75 }, 66, 74],
    ['Capella', { rightAscensionDeg: 79.17, declinationDeg: 46 }, 273, 56],
    ['Regulus', { rightAscensionDeg: 152.09, declinationDeg: 11.97 }, 156, 41],
  ])('has %s at its true place', (_name, star, azimuth, height) => {
    expectLook(starOn(star).applyMatrix4(skyToGround(SIDEREAL_DEG)), azimuth, height);
  });

  it('turns the stars against the clock round Polaris', () => {
    const [before, after] = [0, 10].map((later) =>
      starOn(VEGA).applyMatrix4(skyToGround(SIDEREAL_DEG + later)),
    );
    expect(after.x).toBeGreaterThan(before.x);
    expect(after.y).toBeGreaterThan(before.y);
  });
});

describe('the place of the light', () => {
  it('starts at the flare', () => {
    const flare = auroraPlace(0, 0, FLARE_KM);
    expect(flare.distanceTo(siteOn(FLARE, radiiAt(FLARE_KM)))).toBeLessThan(1e-6);
  });

  it('goes to the pole, to the east and up', () => {
    const toGround = earthToGround(FLARE);
    const at = (east: number, north: number, height: number) =>
      auroraPlace(east, north, height).applyMatrix4(toGround);
    const foot = at(0, 0, FLARE_KM);
    expect(at(0, 100, FLARE_KM).z).toBeLessThan(foot.z - 95_000);
    expect(at(100, 0, FLARE_KM).x).toBeGreaterThan(foot.x + 95_000);
    expect(at(0, 0, 200).y).toBeGreaterThan(foot.y + 95_000);
  });

  it('leans its rays to the south, so that they meet in the crown', () => {
    const toGround = earthToGround(FLARE);
    const [low, high] = [FLARE_KM, 250].map((km) => auroraPlace(0, 0, km).applyMatrix4(toGround));
    const crown = azel(CROWN.azimuthDeg, CROWN.heightDeg);
    expect(toDegrees(high.sub(low).angleTo(crown))).toBeLessThan(2.5);
  });

  it('comes over the head when the reader walks there', () => {
    const flare = siteOn(FLARE, radiiAt(FLARE_KM));
    expectLook(flare.clone().applyMatrix4(earthToGround(siteAt(300))), 23, 17, 1);
    expect(lookOf(flare.applyMatrix4(earthToGround(siteAt(0))))[1]).toBeGreaterThan(89);
  });
});

describe('the field stage', () => {
  it('has the Sun on the left, the tail on the right and north above', () => {
    expect(fieldToStage([10, 0]).x).toBe(-10);
    expect(fieldToStage([-20, 3], 4)).toEqual(new Vector3(20, 3, 4));
  });
});
