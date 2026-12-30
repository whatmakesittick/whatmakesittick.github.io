import { describe, expect, it } from 'vitest';
import { toDegrees } from '@core/math';
import type { CityId, EventId } from '../ids';
import { bestView, circumstancesOf, lookAt, seesTheSun } from './local';
import { angleOf } from './rim';

function clock(hours: number, minutes: number, seconds: number): number {
  return hours * 3600 + minutes * 60 + seconds;
}

const tarifa = circumstancesOf('aug2', 'tarifa');

describe('circumstancesOf', () => {
  it.each([
    ['aug2', 'tarifa', clock(8, 45, 9), clock(8, 49, 48), 279],
    ['aug2', 'luxor', clock(10, 2, 8), clock(10, 8, 28), 381],
    ['aug2', 'mecca', clock(10, 24, 15), clock(10, 29, 21), 306],
    ['last', 'leon', clock(18, 28, 22), clock(18, 30, 7), 105],
  ] as const)('gives the dark of %s at %s within 2 s', (event, place, second, third, seconds) => {
    const { kind, c2, c3, seconds: lasts } = circumstancesOf(event, place);
    expect(kind).toBe('total');
    expect(Math.abs((c2 ?? 0) - second)).toBeLessThan(2.5);
    expect(Math.abs((c3 ?? 0) - third)).toBeLessThan(2.5);
    expect(Math.round(lasts)).toBe(seconds);
  });

  it.each([
    ['madrid', 86],
    ['paris', 51],
    ['berlin', 34],
    ['kyiv', 27],
  ] as const)('covers the share of the facts sheet at %s', (place: CityId, percent) => {
    const { kind, covered, seconds } = circumstancesOf('aug2', place);
    expect(kind).toBe('partial');
    expect(Math.round(covered * 100)).toBe(percent);
    expect(seconds).toBe(0);
  });

  it('leaves Madrid just outside the track of 2026', () => {
    expect(circumstancesOf('last', 'madrid').kind).toBe('partial');
  });

  it('makes a ring in February', () => {
    const { kind, covered, seconds } = circumstancesOf('feb6', 'atlantic');
    expect(kind).toBe('ring');
    expect(covered).toBeCloseTo(0.861, 3);
    expect(Math.abs(seconds - 471)).toBeLessThan(2);
  });

  it('has the first and the last bite in Tarifa within 2 s of the published times', () => {
    expect(Math.abs((tarifa.c1 ?? 0) - clock(7, 40, 54))).toBeLessThan(2);
    expect(Math.abs((tarifa.c4 ?? 0) - clock(10, 0, 47))).toBeLessThan(2.5);
  });
});

describe('lookAt', () => {
  const at = (ut: number) => lookAt('aug2', 'tarifa', ut);

  it('keeps a spark of light until the last bead is gone, and none in the dark', () => {
    const { from, to } = tarifa.dark ?? { from: 0, to: 0 };
    expect([from + 0.01, tarifa.max, to - 0.01].map((ut) => at(ut).left)).toEqual([0, 0, 0]);
    expect([from - 0.5, to + 0.5, tarifa.c3 ?? 0].every((ut) => at(ut).left > 0)).toBe(true);
    expect(at(to + 0.5).covered).toBeLessThan(1);
    expect(at(to + 0.5).dark).toBe(false);
  });

  it('puts the Sun where it stands over Tarifa', () => {
    const { altitudeDeg, azimuthDeg } = at(tarifa.max);
    expect(Math.abs(altitudeDeg - 38.2)).toBeLessThan(0.3);
    expect(Math.abs(azimuthDeg - 95.2)).toBeLessThan(0.3);
    expect(at(tarifa.c1 ?? 0).altitudeDeg).toBeCloseTo(24.7, 0);
  });

  it('takes the first bite at the top and leaves the last light at the lower left', () => {
    const [firstRight, firstUp] = at(tarifa.c1 ?? 0).offset;
    expect([firstRight > 0, firstUp > 1.8]).toEqual([true, true]);
    const [right, up] = at(tarifa.c2 ?? 0).offset;
    expect(Math.abs(toDegrees(angleOf([-right, -up])) - 151)).toBeLessThan(1);
    const [backRight, backUp] = at(tarifa.c3 ?? 0).offset;
    expect(Math.abs(toDegrees(angleOf([-backRight, -backUp])) - 5)).toBeLessThan(1);
  });

  it('lets nobody look while a bead shines or the first one is near', () => {
    const { from, to } = tarifa.dark ?? { from: 0, to: 0 };
    expect([from - 0.1, from + 0.1, to - 3.1, to - 2.9].map((ut) => at(ut).eyes)).toEqual([
      'on',
      'off',
      'off',
      'on',
    ]);
    const moved = circumstancesOf('aug2', 'luxor', 381_000);
    expect(lookAt('aug2', 'luxor', moved.c2 ?? 0, 381_000).eyes).toBe('on');
    expect(lookAt('aug2', 'luxor', moved.max, 381_000).eyes).toBe('off');
    expect(lookAt('feb6', 'atlantic', 57_576).eyes).toBe('on');
    expect(lookAt('aug2', 'madrid', 31_876).eyes).toBe('on');
    expect(lookAt('last', 'luxor', 66_575).eyes).toBe('set');
  });

  it('makes a nearer Moon wider and a farther one a ring', () => {
    const ratio = (moonKm: number | null) => lookAt('aug2', 'luxor', 36_318, moonKm).ratio;
    expect(ratio(null)).toBeCloseTo(1.079, 3);
    expect(ratio(357_000)).toBeCloseTo(1.08, 3);
    expect(Math.abs(ratio(385_000) - 1)).toBeLessThan(0.0025);
    expect(ratio(403_000)).toBeCloseTo(0.955, 3);
    expect(circumstancesOf('aug2', 'luxor', 403_000).kind).toBe('ring');
  });
});

describe('bestView', () => {
  it('is the deepest moment while the Sun is up', () => {
    const { ut, sunIsUp, seconds } = bestView('aug2', 'kyiv');
    expect([Math.abs(ut - clock(9, 34, 34)) < 2, sunIsUp, seconds]).toEqual([true, true, 0]);
  });

  it('is sunset in Kyiv and nothing in Luxor in 2026', () => {
    const kyiv = bestView('last', 'kyiv');
    expect(kyiv.sunIsUp).toBe(true);
    expect(kyiv.covered).toBeGreaterThan(0.05);
    expect(kyiv.covered).toBeLessThan(0.09);
    expect(bestView('last', 'luxor')).toMatchObject({ covered: 0, sunIsUp: false });
  });

  it('knows where the Sun is down at the deepest moment', () => {
    const up = (event: EventId, place: CityId) => seesTheSun(event, place);
    expect([up('last', 'leon'), up('last', 'mecca'), up('last', 'kyiv')]).toEqual([
      true,
      false,
      false,
    ]);
  });
});
