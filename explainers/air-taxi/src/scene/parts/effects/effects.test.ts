import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { flightAt } from '../../../model/flight';
import { SUN_POSITIONS, sunDirection } from '../../../theme';
import { groundShare, pushLayout } from './forces';
import { ribbonGeometry, streamLines } from './ribbons';
import { shadowCast } from './shadow';
import { AIR } from './constants';
import { discFlow, inducedVelocity, streamReach, streamTimeScale } from './streamPhysics';

describe('stream physics', () => {
  it('keeps the hover induced speed with no free stream and lowers it with speed', () => {
    expect(inducedVelocity(14, 0, 0)).toBeCloseTo(14, 6);
    expect(inducedVelocity(14, 0, 30)).toBeLessThan(7);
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

  it('ends the column about two disc diameters down unless a surface is in reach', () => {
    expect(streamReach(18, 0)).toBe(AIR.columnM);
    expect(streamReach(2, 0)).toBeCloseTo(2 + AIR.spreadM, 6);
    expect(streamReach(18, 1)).toBeLessThan(AIR.columnM);
  });

  it('slows the shown motion as the aircraft speeds up', () => {
    expect(streamTimeScale(50)).toBeLessThan(streamTimeScale(0));
  });
});

describe('ribbons', () => {
  it('builds two vertices per step and six indices per segment', () => {
    const lines = streamLines().slice(0, 3);
    const geometry = ribbonGeometry(lines, 10);
    expect(geometry.getAttribute('position').count).toBe(3 * 11 * 2);
    expect(geometry.getIndex()?.count).toBe(3 * 10 * 6);
  });

  it('draws every disc and both wing halves', () => {
    const lines = streamLines();
    const discs = new Set(lines.filter(({ wing }) => wing[1] === 0).map(({ line }) => line[0]));
    const wingSides = new Set(
      lines.filter(({ wing }) => wing[1] > 0).map(({ line }) => Math.sign(line[0])),
    );
    expect(discs.size).toBe(6);
    expect(wingSides).toEqual(new Set([-1, 1]));
  });
});

describe('force layout', () => {
  it('closes the push triangle along the pods during the tilt', () => {
    const push = pushLayout(flightAt(38, 'allSix', 0));
    expect(Math.hypot(push.up, push.forward)).toBeCloseTo(push.length, 6);
    expect(push.opacity).toBe(1);
  });

  it('reads the share the pad carries while the propellers spin up', () => {
    expect(groundShare(flightAt(3, 'allSix', 0))).toBeGreaterThan(0);
    expect(groundShare(flightAt(12, 'allSix', 0))).toBe(0);
  });

  it('hides the push arrow in hover, where the column says it all', () => {
    expect(pushLayout(flightAt(12, 'allSix', 0)).opacity).toBe(0);
  });
});

describe('shadow', () => {
  it('drops the sun shadow at dusk and casts it away from the morning sun', () => {
    expect(shadowCast(new Vector3(...sunDirection(SUN_POSITIONS.dark)), 5).sun).toBe(0);
    const sun = new Vector3(...sunDirection(SUN_POSITIONS.light));
    const cast = shadowCast(sun, 5);
    expect(cast.sun).toBeGreaterThan(0);
    expect(cast.offset[0] * sun.x + cast.offset[1] * sun.z).toBeLessThan(0);
  });
});
