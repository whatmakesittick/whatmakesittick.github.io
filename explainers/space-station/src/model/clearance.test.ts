import { describe, expect, it } from 'vitest';
import { packHits } from './clearance.testkit';
import type { Block } from './clearance.testkit';
import { MODULES, RUSSIAN_WINGS } from './layout';
import type { ModulePlace } from './layout';

const DEGREE = Math.PI / 180;
const ANGLES = Array.from({ length: 211 }, (_, i) => (i - 105) * DEGREE);

function around({ from, to, diameter }: ModulePlace): Block {
  const axis = from.findIndex((value, i) => value !== to[i]);
  const bound = (pick: typeof Math.min, sign: number) =>
    ([0, 1, 2] as const).map(
      (i) => pick(from[i], to[i]) + (i === axis ? 0 : (sign * diameter) / 2),
    );
  const [low, high] = [bound(Math.min, -1), bound(Math.max, 1)];
  return { low: [low[0], low[1], low[2]], high: [high[0], high[1], high[2]] };
}

const { x, z, span, width } = RUSSIAN_WINGS.nauka;
const NAUKA_WINGS: Block = {
  low: [x - width / 2, -span / 2, z],
  high: [x + width / 2, span / 2, z],
};

function hits(side: 1 | -1, block: Block): number[] {
  return ANGLES.filter((angle) => packHits(angle, side, block)).map((angle) =>
    Math.round(angle / DEGREE),
  );
}

describe('room for the turning radiators', () => {
  it.each([MODULES.tranquility, MODULES.leonardo, MODULES.beam])('clears %o', (place) => {
    expect(hits(-1, around(place))).toEqual([]);
  });

  it('clears the wings of Nauka on both sides', () => {
    expect(hits(-1, NAUKA_WINGS)).toEqual([]);
    expect(hits(1, NAUKA_WINGS)).toEqual([]);
  });

  it('meets the Bishop airlock only with the port tips turned steeply down', () => {
    const angles = hits(-1, around(MODULES.bishop));
    expect([angles[0], angles.at(-1)]).toEqual([-69, -38]);
    expect(hits(1, around(MODULES.bishop))).toEqual([]);
  });
});
