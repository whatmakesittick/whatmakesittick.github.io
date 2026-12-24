import { describe, expect, it } from 'vitest';
import {
  ALPHA_JOINT,
  BIG_RADIATOR,
  MODULES,
  ROLL_OUT,
  SHIPS,
  SMALL_RADIATOR,
  TRUSS,
  WING,
  horizonDip,
} from './layout';

const DEGREES = 180 / Math.PI;

describe('station layout', () => {
  it('spans 109 m across the wings and 73 m from wing tip to wing tip', () => {
    expect(2 * (WING.outerY + WING.width / 2)).toBeCloseTo(109, 0);
    expect(2 * (WING.rootOffset + WING.length)).toBeCloseTo(73, 0);
  });

  it('leaves a gap between the inner and the outer wings', () => {
    expect(WING.outerY - WING.innerY).toBeGreaterThan(WING.width + 2);
  });

  it('keeps the big radiators on the main truss, inside the alpha joint', () => {
    const { packY, width, gap, perSide } = BIG_RADIATOR;
    const half = (perSide * width + (perSide - 1) * gap) / 2;
    expect(packY - half).toBeGreaterThan(TRUSS.main.from);
    expect(packY + half).toBeLessThan(TRUSS.main.to);
  });

  it('puts wings and small radiators outboard of the alpha joint', () => {
    expect(SMALL_RADIATOR.innerY - SMALL_RADIATOR.width / 2).toBeGreaterThan(ALPHA_JOINT.y);
    expect(WING.innerY - WING.width / 2).toBeGreaterThan(ALPHA_JOINT.y);
  });

  it('covers about half of a wing with its roll-out array', () => {
    expect(ROLL_OUT.width / WING.width).toBeCloseTo(0.5, 1);
    expect(ROLL_OUT.length / WING.length).toBeGreaterThan(0.5);
  });

  it('chains the row of modules without gaps and leaves the forward port empty', () => {
    expect(MODULES.destiny.to).toEqual(MODULES.harmony.from);
    expect(MODULES.unity.to).toEqual(MODULES.destiny.from);
    expect(MODULES.zarya.from).toEqual(MODULES.aftAdapter.to);
    expect(MODULES.zvezda.from).toEqual(MODULES.zarya.to);
    const front = MODULES.forwardAdapter.to[0];
    Object.values(SHIPS).forEach(({ from, to }) => {
      expect(from[0]).toBeLessThan(front);
      expect(to[0]).toBeLessThan(front);
    });
  });

  it('sees the horizon 20 degrees below the level plane', () => {
    expect(horizonDip() * DEGREES).toBeCloseTo(20, 0);
  });
});
