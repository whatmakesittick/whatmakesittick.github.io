import { describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import type { Plan, SignalId } from '../ids';
import { MOMENTS } from './clock';
import { CHEYENNE_KM, RADAR_BEARING_DEG } from './radar';
import {
  RADAR_AREA,
  RAIN_CODE,
  WIND_CODE,
  paintRows,
  rainAt,
  weatherAt,
  windAlongBeam,
} from './radarPicture';
import type { RadarPicture } from './radarPicture';
import { towardsBearing } from './scale';

const HOOKED = weatherAt(MOMENTS.hook);
const MATURE = weatherAt(MOMENTS.cone);
const LOW = 300;

function paintRadar(signal: SignalId, distanceKm: number, minute: number): RadarPicture {
  return runNow(paintRows({ signal, distanceKm, minute }));
}

function codeAt(picture: RadarPicture, [x, z]: Plan): number {
  const column = Math.floor((x - RADAR_AREA.west) / picture.cellM);
  const row = Math.floor((z - RADAR_AREA.north) / picture.cellM);
  return picture.codes[row * picture.columns + column];
}

function beside(side: 1 | -1, awayM: number): Plan {
  const [x, z] = towardsBearing(RADAR_BEARING_DEG + side * 90);
  return [MATURE.foot[0] + x * awayM, MATURE.foot[1] + z * awayM];
}

describe('the radar picture', () => {
  it('has its heavy rain north-east of the tornado and nothing south of it', () => {
    expect(rainAt(4000, -5000, LOW, HOOKED)).toBeGreaterThan(55);
    expect(rainAt(13_000, -14_000, LOW, HOOKED)).toBeGreaterThan(20);
    expect(rainAt(0, 9000, LOW, HOOKED)).toBe(0);
  });

  it('draws the hook low down only, round the west and south of the tornado', () => {
    const [west, south] = [
      [-2400, -1500],
      [500, 1400],
    ] as const;
    [west, south].forEach(([x, z]) => {
      expect(rainAt(x, z, LOW, HOOKED)).toBeGreaterThan(40);
      expect(rainAt(x, z, 5000, HOOKED)).toBeLessThan(35);
    });
    expect(rainAt(0, 0, LOW, HOOKED)).toBeLessThan(30);
    expect(rainAt(900, -1700, LOW, HOOKED)).toBeLessThan(20);
  });

  it('opens an eye without rain once the tornado is there', () => {
    const [x, z] = MATURE.foot;
    expect(rainAt(x, z, LOW, MATURE)).toBeLessThan(5);
  });

  it('puts the air that comes on the left and the air that goes on the right of the radar', () => {
    const [left, right] = ([-1, 1] as const).map((side) => beside(side, 200));
    expect(windAlongBeam(...left, LOW, MATURE)).toBeLessThan(-40);
    expect(windAlongBeam(...right, LOW, MATURE)).toBeGreaterThan(40);
  });

  it('blurs with distance: fewer cells, no hook, calmer colours side by side', () => {
    const [near, usual, far] = [20, CHEYENNE_KM, 200].map((km) =>
      paintRadar('rain', km, MOMENTS.hook),
    );
    expect(near.columns).toBeGreaterThan(2 * usual.columns);
    expect(usual.columns).toBeGreaterThan(2 * far.columns);
    const hook: Plan = [-2300, -1500];
    expect(codeAt(near, hook) * RAIN_CODE.step).toBeGreaterThan(38);
    expect(codeAt(far, [-1800, 900]) * RAIN_CODE.step).toBeLessThan(38);
    const range = ({ codes }: RadarPicture) => {
      const seen = codes.filter((code) => code > 0);
      return (Math.max(...seen) - Math.min(...seen)) * WIND_CODE.step;
    };
    const [closeWind, farWind] = [20, 200].map((km) => paintRadar('wind', km, MOMENTS.cone));
    expect(range(closeWind)).toBeGreaterThan(1.3 * range(farWind));
  });

  it('is the same picture every time', () => {
    const [one, other] = [1, 2].map(() => paintRadar('wind', CHEYENNE_KM, MOMENTS.hook));
    expect(one.codes).toEqual(other.codes);
    expect(one.codes).toHaveLength(one.columns ** 2);
  });
});
