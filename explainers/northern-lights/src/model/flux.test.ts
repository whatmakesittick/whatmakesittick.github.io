import { describe, expect, it } from 'vitest';
import type { Vec2 } from '../ids';
import { secondsAt } from './clock';
import { EDGE_LEVEL, FEET, bendTail, fluxAt, footLines, plasmoidLoops, traceLevel } from './flux';
import type { FieldShape } from './flux';
import { PROBES } from './scale';
import { tailAt } from './tail';
import { NIGHT_KMS, NOSE_RE, noseReOf } from './wind';

function shapeAt(unit: number, kms = NIGHT_KMS, south = true): FieldShape {
  return { ...tailAt(unit, secondsAt(unit), south), noseRe: noseReOf(kms) };
}

function closedNightLines(shape: FieldShape): readonly (readonly Vec2[])[] {
  return FEET.filter(({ side }) => side === 'night')
    .flatMap((foot) => footLines(foot, shape))
    .filter(({ end }) => end === 'earth')
    .map(({ points }) => points);
}

function longest(shape: FieldShape): number {
  return Math.max(
    ...closedNightLines(shape)
      .flat()
      .map(([x]) => -x),
  );
}

function axisSlope(at: number, shape: FieldShape): number {
  return (fluxAt(-at - 0.01, 0, shape) - fluxAt(-at + 0.01, 0, shape)) / 0.02;
}

describe('the magnetic field', () => {
  it('is a dipole near the Earth', () => {
    [0, 22, 50].forEach((unit) =>
      [-2, 2].forEach((x) =>
        expect(fluxAt(x, 0.5, shapeAt(unit))).toBeCloseTo(x / Math.hypot(x, 0.5) ** 1.5, 1),
      ),
    );
  });

  it('ends on the day side where the wind stops it', () => {
    [NIGHT_KMS, 700].forEach((kms) => {
      const shape = shapeAt(0, kms);
      expect(fluxAt(shape.noseRe, 0, shape)).toBeCloseTo(EDGE_LEVEL, 2);
    });
    expect(noseReOf(700)).toBeLessThan(NOSE_RE);
  });

  it('keeps its lines on their level', () => {
    const shape = shapeAt(30);
    FEET.flatMap((foot) => footLines(foot, shape)).forEach(({ points }) => {
      const level = fluxAt(points[0][0], points[0][1], shape);
      points
        .slice(0, -1)
        .forEach(([x, z]) => expect(Math.abs(fluxAt(x, z, shape) - level)).toBeLessThan(0.02));
    });
  });

  it('stretches closed lines far down the tail before the snap', () => {
    expect(longest(shapeAt(22))).toBeGreaterThan(longest(shapeAt(0)) + 3);
    expect(longest(shapeAt(22))).toBeGreaterThan(15);
    expect(longest(shapeAt(82))).toBeLessThan(longest(shapeAt(22)));
  });

  it('crosses at the snap after it, and nowhere before', () => {
    const [before, after] = [shapeAt(21.9), shapeAt(30)];
    for (let at = 8; at < 40; at += 1) expect(axisSlope(at, before)).toBeGreaterThan(0);
    expect(axisSlope(17, after)).toBeGreaterThan(0);
    expect(axisSlope(22, after)).toBeLessThan(0);
  });

  it('wraps the bubble in closed lines until the cut has reached the last of them', () => {
    expect(longest(shapeAt(30))).toBeGreaterThan(shapeAt(30).xLineRe + 10);
    [40, 44, 50].forEach((unit) => {
      const shape = shapeAt(unit);
      expect(longest(shape)).toBeLessThan(shape.xLineRe + 0.5);
    });
  });

  it('lets a bubble with closed lines of its own go away', () => {
    expect(plasmoidLoops(shapeAt(21))).toHaveLength(0);
    const middles = [30, 38, 46].map((unit) => {
      const loops = plasmoidLoops(shapeAt(unit));
      expect(loops.length).toBeGreaterThan(0);
      const xs = loops.flatMap(({ points }) => points.map(([x]) => x));
      return (Math.min(...xs) + Math.max(...xs)) / 2;
    });
    expect(middles[1]).toBeLessThan(middles[0]);
    expect(middles[2]).toBeLessThan(middles[1]);
  });

  it('keeps the tail calm when the field of the wind points north', () => {
    const shape = shapeAt(40, NIGHT_KMS, false);
    expect(plasmoidLoops(shape)).toHaveLength(0);
    expect(longest(shape)).toBeCloseTo(longest(shapeAt(0)), 0);
  });

  it('starts every line on the Earth and leaves outwards', () => {
    const shape = shapeAt(22);
    FEET.flatMap((foot) => footLines(foot, shape)).forEach(({ points }) => {
      expect(Math.hypot(...points[0])).toBeCloseTo(1.02);
      expect(Math.hypot(...points[1])).toBeGreaterThan(1.02);
    });
    expect(traceLevel([-6, 0], 1, shape).points.length).toBeGreaterThan(10);
  });

  it('bends the tail past the spacecraft', () => {
    Object.values(PROBES).forEach(([x, , z]) => {
      const [, height] = bendTail([x, 0], NOSE_RE);
      expect(height).toBeLessThan(0);
      expect(Math.abs(height - z)).toBeLessThan(1);
    });
  });
});
