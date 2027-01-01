import { describe, expect, it } from 'vitest';
import {
  FEET,
  FIRST_LIGHT_S,
  NIGHT_KMS,
  SURFACE_RE,
  noseReOf,
  secondsAt,
  tailAt,
} from '../../model';
import type { FieldShape } from '../../model';
import { FIELD_ROWS, ROWS_A_FOOT, traceField, waveFrontRe } from './tracing';
import type { TracedLine } from './tracing';

function shapeAt(unit: number, south = true): FieldShape {
  return { ...tailAt(unit, secondsAt(unit), south), noseRe: noseReOf(NIGHT_KMS) };
}

const twinsAt = (unit: number, south = true): TracedLine[] =>
  traceField(shapeAt(unit, south)).filter(
    (line, row): line is TracedLine => line !== null && row % ROWS_A_FOOT === 2,
  );

describe('the drawn field lines', () => {
  it('keep one place in the sheet for each foot', () => {
    expect(FIELD_ROWS).toBe(FEET.length * ROWS_A_FOOT);
    [0, 22, 30, 60].forEach((unit) => expect(traceField(shapeAt(unit))).toHaveLength(FIELD_ROWS));
  });

  it('are cut in two only from the snap on and only when the field points south', () => {
    expect(twinsAt(20)).toHaveLength(0);
    expect(twinsAt(40, false)).toHaveLength(0);
    expect(twinsAt(22).length).toBeGreaterThan(0);
    expect(twinsAt(40).length).toBeGreaterThan(twinsAt(22).length);
  });

  it('leave both halves of a fresh cut close to the place of the snap', () => {
    const units = Array.from({ length: 40 }, (_, step) => 21 + step * 0.05);
    const lines = traceField(shapeAt(units.find((unit) => twinsAt(unit).length > 0) ?? 0));
    const row = lines.findIndex((line, at) => line !== null && at % ROWS_A_FOOT === 2);
    const [home, away] = [lines[row - 2], lines[row]];
    const reach = Math.max(...(home?.points ?? []).map(([x]) => -x));
    const nearest = Math.min(...(away?.points ?? []).map(([x]) => -x));
    expect(nearest - reach).toBeLessThan(6);
    expect(nearest).toBeGreaterThan(reach);
    expect(home?.hot).toBeGreaterThan(0.1);
  });

  it('close the lines of the bubble on themselves', () => {
    const loops = twinsAt(38).filter(({ kind }) => kind === 'loop');
    expect(loops.length).toBeGreaterThan(1);
    loops.forEach(({ points }) => expect(points[0]).toEqual(points[points.length - 1]));
  });

  it('join the ends of a bubble line away from its sharp tip', () => {
    const loops = twinsAt(38).filter(({ kind }) => kind === 'loop');
    loops.forEach(({ points }) => {
      const tip = Math.max(...points.map(([x]) => -x));
      expect(tip + points[0][0]).toBeGreaterThan(1);
    });
  });
});

describe('the wave along the field lines', () => {
  it('leaves the place of the snap and reaches the Earth when the arc brightens', () => {
    expect(waveFrontRe(0, 20)).toBe(20);
    expect(waveFrontRe(FIRST_LIGHT_S, 20)).toBe(SURFACE_RE);
  });
});
