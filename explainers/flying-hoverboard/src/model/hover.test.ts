import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { BATTERY_KG, BOARD_KG, DISC_AREA_M2, G } from './constants';
import {
  groundEffect,
  hoverMinutes,
  hoverPowerKw,
  idealPowerW,
  totalMassKg,
  wakeSpeed,
} from './hover';
import { BOARD, MASS_HEIGHTS, RIDER, comHeight } from './layout';

const KW = 1000;
const ROD_INERTIA_DIVISOR = 12;
const BOARD_GYRATION_M = 0.5;

function rollInertia(riderKg: number): number {
  const centre = comHeight(riderKg);
  const [, height, width] = BOARD.battery.size;
  const rider =
    (riderKg * RIDER.stature * RIDER.stature) / ROD_INERTIA_DIVISOR +
    riderKg * (RIDER.comY - centre) ** 2;
  const battery =
    (BATTERY_KG * (height * height + width * width)) / ROD_INERTIA_DIVISOR +
    BATTERY_KG * (MASS_HEIGHTS.battery - centre) ** 2;
  const board =
    BOARD_KG * BOARD_GYRATION_M * BOARD_GYRATION_M + BOARD_KG * (MASS_HEIGHTS.board - centre) ** 2;
  return rider + battery + board;
}

function tipSeconds(riderKg: number, shiftM: number, angleRad: number): number {
  const moment = riderKg * G * shiftM;
  return Math.sqrt((2 * angleRad * rollInertia(riderKg)) / moment);
}

describe('hover', () => {
  it('needs about 17 kW ideal and 28.4 kW of electricity for 130 kg', () => {
    expect(DISC_AREA_M2).toBeCloseTo(2.919, 3);
    expect(idealPowerW(130 * G, DISC_AREA_M2) / KW).toBeCloseTo(17.0, 1);
    expect(hoverPowerKw(130, 'all')).toBeCloseTo(28.4, 1);
    expect(wakeSpeed(130 * G)).toBeCloseTo(26.7, 1);
  });

  it('matches the rider table at hover', () => {
    const table = [
      { rider: 60, all: 23.6, out: 25.5, minutes: 11.2, wake: 25.1 },
      { rider: 75, all: 28.4, out: 30.6, minutes: 9.3, wake: 26.7 },
      { rider: 100, all: 36.9, out: 39.9, minutes: 7.2, wake: 29.2 },
    ];
    table.forEach(({ rider, all, out, minutes, wake }) => {
      const mass = totalMassKg(rider);
      expect(hoverPowerKw(mass, 'all')).toBeCloseTo(all, 1);
      expect(hoverPowerKw(mass, 'oneOut')).toBeCloseTo(out, 1);
      expect(hoverMinutes(mass, 30, 'all')).toBeCloseTo(minutes, 1);
      expect(wakeSpeed(mass * G)).toBeCloseTo(wake, 1);
    });
  });

  it('follows the ground effect curve and fades within a propeller width', () => {
    const radius = 0.3048;
    expect(groundEffect(radius / 2)).toBeCloseTo(4 / 3, 6);
    expect(groundEffect(radius)).toBeCloseTo(1.0667, 4);
    expect(groundEffect(2 * radius)).toBeCloseTo(1.016, 3);
    expect(groundEffect(0.01)).toBeCloseTo(groundEffect(radius / 2), 9);
  });

  it('gives diminishing hover time for a bigger battery', () => {
    const sweep = [
      [10, 4.0],
      [20, 7.0],
      [30, 9.3],
      [45, 11.9],
      [60, 13.7],
      [80, 15.3],
      [100, 16.3],
      [150, 17.5],
    ] as const;
    sweep.forEach(([battery, minutes]) =>
      expect(hoverMinutes(totalMassKg(75, battery), battery, 'all')).toBeCloseTo(minutes, 1),
    );
  });

  it('tips 10 degrees from a 5 cm shift in about 0.7 s', () => {
    expect(rollInertia(75)).toBeCloseTo(53.6, 1);
    const angle = toRadians(10);
    expect(tipSeconds(60, 0.05, angle)).toBeCloseTo(0.75, 2);
    expect(tipSeconds(75, 0.05, angle)).toBeCloseTo(0.71, 2);
    expect(tipSeconds(100, 0.05, angle)).toBeCloseTo(0.67, 2);
  });
});
