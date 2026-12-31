import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ARC_COUNT, EARTH_KM } from '../../model';
import { auroraPlace } from '../stage';
import { emptyPath } from './path';
import {
  ARC_LEAN,
  ORIGIN_KM,
  STRANDS,
  STRIDE,
  emptyTrack,
  placeKm,
  trackOf,
  writeTrack,
} from './strands';

function straightPath(points: number) {
  const path = emptyPath(points);
  path.east.forEach((_, index) => {
    path.east[index] = index * 10;
    path.north[index] = 30;
  });
  return path;
}

describe('the strands', () => {
  it('draw every arc', () => {
    expect(new Set(STRANDS.map(({ arc }) => arc)).size).toBe(ARC_COUNT);
  });

  it('stand where the stage puts the aurora', () => {
    const path = straightPath(12);
    const track = emptyTrack(12);
    trackOf(path, 0, track);
    [80, 102, 300].forEach((km) => {
      const place = placeKm(track.north[5], track.turn[5], ARC_LEAN, km, new Vector3());
      const wanted = auroraPlace(50, 30, km).multiplyScalar(EARTH_KM).sub(ORIGIN_KM);
      expect(place.distanceTo(wanted)).toBeLessThan(0.01);
    });
  });

  it('lie beside the path by their distance', () => {
    const path = straightPath(12);
    const [middle, aside] = [emptyTrack(12), emptyTrack(12)];
    trackOf(path, 0, middle);
    trackOf(path, 20, aside);
    const at = ({ north, turn }: typeof middle) =>
      placeKm(north[5], turn[5], ARC_LEAN, 100, new Vector3());
    expect(at(middle).distanceTo(at(aside))).toBeCloseTo(20, 0);
  });

  it('write a foot, a rise and a light for each point', () => {
    const track = emptyTrack(12);
    trackOf(straightPath(12), 0, track);
    const points = new Float32Array(20 * STRIDE);
    const end = writeTrack(
      track,
      3,
      () => ARC_LEAN,
      () => 0.5,
      points,
      4,
    );
    expect(end).toBe(16);
    expect(points.subarray(0, 4 * STRIDE).every((value) => value === 0)).toBe(true);
    const [, , , along, x, y, z, light] = points.subarray(4 * STRIDE);
    expect(Math.floor(along)).toBe(3);
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 1);
    expect(light).toBe(0.5);
  });
});
