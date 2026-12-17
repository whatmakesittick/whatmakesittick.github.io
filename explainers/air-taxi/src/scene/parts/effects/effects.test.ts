import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { flightAt } from '../../../model/flight';
import { PROPELLER_RADIUS_M } from '../../../model/scale';
import { SUN_POSITIONS, sunDirection } from '../../../theme';
import { downwashStrength } from './downwash';
import { groundShare, pushLayout } from './forces';
import { noiseValues } from './noise';
import { schemeOfSun } from './palette';
import { discLines, ribbonGeometry, wingLines } from './ribbons';
import { shadowCast } from './shadow';
import { contraction, discFlow, flowTime, inducedVelocity, streamTimeScale } from './streamPhysics';

const R = PROPELLER_RADIUS_M;

describe('stream physics', () => {
  it('keeps the hover induced speed with no free stream and lowers it with speed', () => {
    expect(inducedVelocity(14, 0, 0)).toBeCloseTo(14, 6);
    expect(inducedVelocity(14, 0, 30)).toBeLessThan(7);
  });

  it('contracts the stream below the disc and widens it above', () => {
    expect(contraction(0, R, 1, 14)).toBeCloseTo(1, 6);
    expect(contraction(4, R, 1, 14)).toBeLessThan(0.8);
    expect(contraction(-1.5, R, 1, 14)).toBeGreaterThan(1.3);
  });

  it('measures flow time from the disc, rising downstream', () => {
    expect(flowTime(0, R, 2, 14)).toBeCloseTo(0, 6);
    expect(flowTime(1, R, 2, 14)).toBeGreaterThan(0);
    expect(flowTime(-1, R, 2, 14)).toBeLessThan(0);
    expect(flowTime(3, R, 2, 14)).toBeGreaterThan(flowTime(2, R, 2, 14));
  });

  it('blows straight back through a forward disc in cruise', () => {
    const flow = discFlow([1, 0, 0], 53, 0.1, 280);
    expect(flow.perp.every((value) => Math.abs(value) < 1e-9)).toBe(true);
    expect(flow.axial).toBeCloseTo(53, 6);
    expect(flow.strength).toBeGreaterThan(0);
  });

  it('draws nothing for a stopped propeller', () => {
    expect(discFlow([0, 1, 0], 0, 1, 0).strength).toBe(0);
  });

  it('slows the shown motion as the aircraft speeds up', () => {
    expect(streamTimeScale(50)).toBeLessThan(streamTimeScale(0));
  });
});

describe('ribbons', () => {
  it('builds two vertices per step and six indices per segment', () => {
    const lines = discLines(3, 2);
    const geometry = ribbonGeometry({ line: lines }, 10);
    expect(geometry.getAttribute('position').count).toBe(6 * 11 * 2);
    expect(geometry.getIndex()?.count).toBe(6 * 10 * 6);
  });

  it('seeds wing lines on both sides with a section each', () => {
    const { line, wing } = wingLines([3]);
    expect(line.length).toBe(wing?.length);
    expect(new Set(line.map(([z]) => Math.sign(z)))).toEqual(new Set([-1, 1]));
  });
});

describe('force layout', () => {
  it('closes the push triangle along the pods during the tilt', () => {
    const push = pushLayout(flightAt(38, 'allSix', 0));
    expect(Math.hypot(push.up, push.forward)).toBeCloseTo(push.length, 6);
    expect(push.opacity).toBe(1);
  });

  it('reads the pad share when the model gives one and none before', () => {
    const flight = flightAt(3, 'allSix', 0);
    expect(groundShare(flight)).toBe(0);
    const forces = { ...flight.forces, ground: 0.4 };
    expect(groundShare({ ...flight, forces })).toBe(0.4);
  });

  it('hides the push arrow in hover, where the column says it all', () => {
    expect(pushLayout(flightAt(12, 'allSix', 0)).opacity).toBe(0);
  });
});

describe('downwash, shadow, noise and scheme', () => {
  it('rolls hardest on the deck and fades with height', () => {
    expect(downwashStrength(0, 1, 1)).toBe(1);
    expect(downwashStrength(30, 1, 1)).toBe(0);
    expect(downwashStrength(10, 1, 1)).toBeLessThan(downwashStrength(2, 1, 1));
  });

  it('drops the sun shadow at dusk and casts it away from the morning sun', () => {
    expect(shadowCast(new Vector3(...sunDirection(SUN_POSITIONS.dark)), 5).sun).toBe(0);
    const sun = new Vector3(...sunDirection(SUN_POSITIONS.light));
    const cast = shadowCast(sun, 5);
    expect(cast.sun).toBeGreaterThan(0);
    expect(cast.offset[0] * sun.x + cast.offset[1] * sun.z).toBeLessThan(0);
  });

  it('bakes a tile between zero and one', () => {
    const values = noiseValues(16);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThanOrEqual(1);
  });

  it('tells the scheme from the sun', () => {
    expect(schemeOfSun(new Vector3(...sunDirection(SUN_POSITIONS.light)))).toBe('light');
    expect(schemeOfSun(new Vector3(...sunDirection(SUN_POSITIONS.dark)))).toBe('dark');
  });
});
