import { describe, expect, it } from 'vitest';
import { PIECE_IDS } from '../ids';
import type { PieceId, Run } from '../ids';
import { CYCLE, FLIGHT, KEPT, aimedRun, momentUnit } from './clock';
import { chutesAt, fireAt, padAt, pieceAt, piecesAt, sideOf, wingsAt } from './pieces';
import { poseAt } from './place';
import { GROUND_Y, SEA_Y } from './scale';
import { dot } from './vectors';

const AIMED = aimedRun(3545);
const RUNS: readonly Run[] = [FLIGHT, KEPT, AIMED];
const LEAVES: Readonly<Record<PieceId, number>> = {
  boosterEast: momentUnit('boosters'),
  boosterWest: momentUnit('boosters'),
  tower: momentUnit('tower'),
  panels: momentUnit('tower'),
  core: momentUnit('core'),
  upper: momentUnit('upper'),
  module: momentUnit('module'),
  cover: momentUnit('cover'),
};

function gap(a: readonly number[], b: readonly number[]): number {
  return Math.hypot(...a.map((value, index) => value - b[index]));
}

describe('pieces', () => {
  it('leave one after the other', () => {
    PIECE_IDS.forEach((piece) => {
      const at = LEAVES[piece];
      expect(pieceAt(piece, at - 0.01, FLIGHT).state).toBe('on');
      expect(pieceAt(piece, at + 0.01, FLIGHT).state).toBe('away');
      expect(pieceAt(piece, CYCLE, FLIGHT)).toMatchObject({ state: 'gone', fade: 0 });
    });
  });

  it('start to move without a jump', () => {
    PIECE_IDS.forEach((piece) => {
      const [before, after] = [-0.001, 0.001].map((step) =>
        pieceAt(piece, LEAVES[piece] + step, FLIGHT),
      );
      expect(gap(before.at, after.at)).toBeLessThan(0.1);
      expect(after.fade).toBe(1);
    });
  });

  it('move away from what flies on', () => {
    const reach = (piece: PieceId, units: number) =>
      gap(
        pieceAt(piece, LEAVES[piece] + units, FLIGHT).at,
        pieceAt(piece, LEAVES[piece], FLIGHT).at,
      );
    (['boosterEast', 'tower', 'core', 'upper', 'module', 'cover'] as const).forEach((piece) =>
      expect(reach(piece, 1.4)).toBeGreaterThan(reach(piece, 0.7)),
    );
  });

  it('all stay on when nothing is dropped, and the module stays on the wrong paths', () => {
    PIECE_IDS.forEach((piece) => expect(pieceAt(piece, CYCLE, KEPT).state).toBe('on'));
    const { module, cover, upper } = piecesAt(CYCLE, AIMED);
    expect([module.state, cover.state, upper.state]).toEqual(['on', 'on', 'gone']);
  });

  it('have finite readings everywhere', () => {
    RUNS.forEach((run) => {
      for (let unit = 0; unit <= CYCLE; unit += 0.5) {
        Object.values(piecesAt(unit, run)).forEach(({ at, nose, turn, spread, fade }) => {
          [...at, ...nose, turn, spread, fade].forEach((value) =>
            expect(Number.isFinite(value)).toBe(true),
          );
          expect(fade).toBeGreaterThanOrEqual(0);
        });
      }
    });
  });

  it('put the side of the rocket across its nose', () => {
    expect(sideOf([0, 1, 0])).toEqual([1, 0, 0]);
    [30, 50, 58, 72, 88].forEach((unit) => {
      const { nose } = poseAt(unit, FLIGHT);
      expect(dot(sideOf(nose), nose)).toBeCloseTo(0, 9);
    });
  });
});

describe('fire', () => {
  it('lights the four engines one after the other, then the boosters', () => {
    const [first, last] = [fireAt(9.8, FLIGHT).engines[0], fireAt(9.8, FLIGHT).engines[1]];
    expect(first).toBeGreaterThan(last);
    expect(fireAt(11.9, FLIGHT)).toMatchObject({ engines: [1, 1, 1, 1], boosters: 0 });
    expect(fireAt(12, FLIGHT)).toMatchObject({ engines: [1, 1, 1, 1], boosters: 1 });
    expect(fireAt(9, FLIGHT).engines).toEqual([0, 0, 0, 0]);
  });

  it('burns the upper stage twice and Orion once', () => {
    const burning = (key: 'upper' | 'orion', run: Run) =>
      Array.from({ length: 1001 }, (_, index) => fireAt(index / 10, run)[key] > 0.5);
    const starts = (lit: readonly boolean[]) =>
      lit.filter((on, index) => on && !lit[index - 1]).length;
    expect(starts(burning('upper', FLIGHT))).toBe(2);
    expect(starts(burning('orion', FLIGHT))).toBe(1);
    expect(starts(burning('upper', KEPT))).toBe(0);
    expect(starts(burning('orion', KEPT))).toBe(0);
  });

  it('glows on the way in only, brightest early', () => {
    const heats = Array.from({ length: 141 }, (_, index) => fireAt(86 + index / 10, FLIGHT).heat);
    expect(Math.max(...heats)).toBeGreaterThan(0.98);
    expect(heats.indexOf(Math.max(...heats))).toBeLessThan(35);
    expect(fireAt(84, FLIGHT).heat).toBe(0);
    expect(fireAt(95, FLIGHT).heat).toBeLessThan(0.01);
    expect(fireAt(CYCLE, AIMED).heat).toBe(0);
  });

  it('spreads the plume as the air gets thin', () => {
    expect(fireAt(12, FLIGHT).spread).toBeCloseTo(1, 6);
    expect(fireAt(30, FLIGHT).spread).toBeGreaterThan(4);
  });
});

describe('pad, parachutes and wings', () => {
  it('stands on the ground, leaves it, and ends in the sea', () => {
    expect(padAt(12, FLIGHT)).toMatchObject({ groundY: GROUND_Y, water: 1 });
    expect(padAt(12, FLIGHT).groundX).toBeCloseTo(0, 9);
    expect(padAt(20, FLIGHT).groundY).toBeLessThan(GROUND_Y - 100);
    expect(padAt(CYCLE, FLIGHT).groundY).toBeCloseTo(SEA_Y, 9);
    expect(padAt(0, FLIGHT)).toMatchObject({ arms: 0, water: 0, vapour: 1 });
    expect(padAt(14, FLIGHT)).toMatchObject({ arms: 1, water: 1, vapour: 0 });
  });

  it('opens the parachutes in order', () => {
    expect(chutesAt(92, FLIGHT)).toEqual({ drogues: 0, mains: 0, slack: 0 });
    expect(chutesAt(94, FLIGHT)).toEqual({ drogues: 1, mains: 0, slack: 0 });
    expect(chutesAt(98, FLIGHT)).toEqual({ drogues: 0, mains: 1, slack: 0 });
    expect(chutesAt(95.5, FLIGHT).mains).toBeCloseTo(0.35, 1);
    expect(chutesAt(CYCLE, FLIGHT).slack).toBe(1);
    expect(chutesAt(98, AIMED).mains).toBe(0);
  });

  it('unfolds the wings once', () => {
    expect(wingsAt(48, FLIGHT)).toBe(0);
    expect(wingsAt(49.4, FLIGHT)).toBeGreaterThan(0.2);
    expect(wingsAt(50, FLIGHT)).toBe(1);
    expect(wingsAt(60, KEPT)).toBe(0);
  });
});
