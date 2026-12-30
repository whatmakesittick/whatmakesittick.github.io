import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import { runNow } from '@core/scene/pacing';
import { STANDPOINT, heightAngleDeg } from '../../../model';
import type { StraitGrid } from '../../geometry/straitData';
import { loadStrait } from '../../worlds';
import { TOWER_AT } from '../shaders/shade';
import { noiseTile } from './noise';
import { GROUND, farLand, islandHeight, shoreAt } from './relief';

const BESIDE_JEBEL_MUSA = [118, 126] as const;
const ON_THE_GRID_DEG = 0.1;

function skyline(geometry: BufferGeometry, [from, to]: readonly [number, number]): number {
  const { position } = geometry.attributes;
  const at = new Vector3();
  let highest = -90;
  for (let index = 0; index < position.count; index += 1) {
    at.fromBufferAttribute(position, index);
    const azimuth = toDegrees(Math.atan2(at.x, -at.z));
    if (azimuth < from || azimuth > to) continue;
    const angle = Math.atan2(at.y - STANDPOINT.eyeM, Math.hypot(at.x, at.z));
    highest = Math.max(highest, toDegrees(angle));
  }
  return highest;
}

function truth(grid: StraitGrid, [from, to]: readonly [number, number]): number {
  let highest = -90;
  grid.heights.forEach((height, index) => {
    const azimuth = toDegrees(grid.azimuthOf(index % grid.azimuths));
    if (azimuth < from || azimuth > to || height <= 0) return;
    const distance = grid.distanceOf(Math.floor(index / grid.azimuths));
    if (distance < 2000) return;
    highest = Math.max(highest, heightAngleDeg(height, distance, STANDPOINT.eyeM));
  });
  return highest;
}

let grid: StraitGrid;
beforeAll(async () => {
  grid = await loadStrait();
});

describe('the far land', () => {
  it.each([1, 2])('keeps the true skyline of Jebel Musa in steps of %i', (step) => {
    const land = runNow(farLand(grid, step));
    const [drawn, real] = [skyline(land, BESIDE_JEBEL_MUSA), truth(grid, BESIDE_JEBEL_MUSA)];
    expect(real).toBeGreaterThan(1);
    expect(Math.abs(drawn - real)).toBeLessThan(ON_THE_GRID_DEG);
  });

  it('leaves out what the hills in front hide', () => {
    const land = runNow(farLand(grid, 1));
    const all = 2 * grid.azimuths * (grid.rings - 1);
    expect((land.index?.count ?? 0) / 3).toBeLessThan(all / 3);
  });
});

describe('the island', () => {
  const noise = runNow(noiseTile());

  it('has a shore without a jump, also in the north', () => {
    const shore = Array.from({ length: 721 }, (_, step) => shoreAt(step / 2));
    shore.slice(1).forEach((metres, step) => {
      expect(Math.abs(metres - shore[step])).toBeLessThan(15);
    });
    expect(shoreAt(-1)).toBeCloseTo(shoreAt(359));
  });

  it('carries the lighthouse, stays below the terrace and ends under the sea', () => {
    const [x, y, z] = TOWER_AT;
    expect(islandHeight(x, z, noise)).toBeGreaterThan(y - 0.4);
    expect(islandHeight(3, 3, noise)).toBe(GROUND.near);
    expect(islandHeight(0, 140, noise)).toBeCloseTo(GROUND.bed);
  });
});
