import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { flightAt } from '../../../model/flight';
import { SUN_POSITIONS, sunDirection } from '../../../theme';
import { propellerArrowM, spinnerTipM, upArrow } from './forces';
import { discFrames } from '../../pose';
import { FORCE_M_PER_WEIGHT } from '../../../model/forces';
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

describe('force arrows', () => {
  it('makes wing and propellers together as long as the weight in steady flight', () => {
    const up = upArrow(flightAt(44, 'allSix', 0).forces);
    expect(up.wing).toBeGreaterThan(0);
    expect(up.held).toBeGreaterThan(up.wing);
    expect(up.held).toBeCloseTo(FORCE_M_PER_WEIGHT, 6);
    expect(up.missing).toBe(0);
  });

  it('shows the missing lift when the propellers tilt early', () => {
    const up = upArrow(flightAt(40, 'allSix', 30).forces);
    expect(up.missing).toBeGreaterThan(0);
    expect(up.held + up.missing).toBeCloseTo(FORCE_M_PER_WEIGHT, 6);
  });

  it('reads the share the pad carries while the propellers spin up', () => {
    expect(upArrow(flightAt(3, 'allSix', 0).forces).pad).toBeGreaterThan(0);
    expect(upArrow(flightAt(12, 'allSix', 0).forces).pad).toBe(0);
  });

  it('gives a stopped propeller no arrow and the four others longer ones', () => {
    const all = flightAt(12, 'allSix', 0);
    const two = flightAt(12, 'twoStopped', 0);
    const allSix = discFrames(all).map((disc) => propellerArrowM(disc, all.forces.propTotal));
    const four = discFrames(two).map((disc) => propellerArrowM(disc, two.forces.propTotal));
    expect(four.filter((length) => length === 0)).toHaveLength(2);
    expect(Math.min(...four.filter((length) => length > 0))).toBeGreaterThan(Math.max(...allSix));
  });

  it('starts every propeller arrow ahead of the hub, at the spinner tip', () => {
    discFrames(flightAt(12, 'allSix', 0)).forEach((disc) => {
      expect(spinnerTipM(disc.station)).toBeGreaterThan(0.2);
      expect(spinnerTipM(disc.station)).toBeLessThan(0.6);
    });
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
