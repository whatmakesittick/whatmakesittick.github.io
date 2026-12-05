import { describe, expect, it } from 'vitest';
import {
  BLOW_COUNT,
  BLOW_INTERVAL_S,
  blowAt,
  blowTimes,
  diveAt,
  exitPoint,
  groupAt,
  pathAt,
} from './dive';
import { CYCLE_UNITS } from './playback';
import { CYCLE_S, PHASE_SECONDS, realSeconds } from './timeMap';

describe('dive reading', () => {
  it('starts at the surface with the group beside her', () => {
    const dive = diveAt(0);
    expect(dive.phase).toBe('breathe');
    expect(dive.depthM).toBe(0);
    expect(dive.x).toBe(0);
    expect(dive.group.x).toBeCloseTo(0, 9);
    expect(dive.group.z).toBeCloseTo(0, 9);
    expect(dive.diveSeconds).toBe(0);
  });

  it('counts minutes into the dive from the fluke-up, up to 45', () => {
    expect(diveAt(150).diveSeconds).toBe(0);
    expect(diveAt(CYCLE_UNITS - 1e-6).diveSeconds / 60).toBeCloseTo(45, 2);
  });

  it('travels steadily forward on a slant, then drifts about 2.4 km a cycle', () => {
    expect(pathAt(PHASE_SECONDS.hunt.start).x).toBeGreaterThan(400);
    expect(pathAt(PHASE_SECONDS.hunt.start).x).toBeLessThan(600);
    expect(exitPoint().x).toBeGreaterThan(2200);
    expect(exitPoint().x).toBeLessThan(2700);
    expect(Math.abs(exitPoint().z)).toBeLessThan(50);
  });

  it('never moves backwards', () => {
    let last = -1;
    for (let s = 0; s <= CYCLE_S; s += 10) {
      expect(pathAt(s).x).toBeGreaterThanOrEqual(last);
      last = pathAt(s).x;
    }
  });

  it('brings the group to where she surfaces, out of sight, during the hunt', () => {
    expect(groupAt(PHASE_SECONDS.hunt.start).x).toBeCloseTo(0, 9);
    expect(groupAt(PHASE_SECONDS.hunt.end).x).toBeCloseTo(exitPoint().x, 6);
    expect(Math.abs(groupAt(PHASE_SECONDS.hunt.start + 1).x)).toBeLessThan(0.01);
    expect(diveAt(999.9).x - diveAt(999.9).group.x).toBeLessThan(50);
  });

  it('blows 42 times, 13 s apart, the last before the fluke-up and the first as she surfaces', () => {
    const times = blowTimes();
    expect(times).toHaveLength(BLOW_COUNT);
    expect(times[1] - times[0]).toBe(BLOW_INTERVAL_S);
    expect(times[times.length - 1]).toBeLessThan(PHASE_SECONDS.descend.start);
    expect(blowAt(times[5] + 1)?.index).toBe(5);
    expect(blowAt(times[5] + 1)?.progress).toBeGreaterThan(0);
    expect(blowAt(CYCLE_S - 2)?.index).toBe(0);
    expect(blowAt(0.5)?.index).toBe(0);
    expect(blowAt(PHASE_SECONDS.hunt.start)).toBeNull();
  });

  it('reads the same pose from the scrubber each time', () => {
    expect(diveAt(512.5)).toEqual(diveAt(512.5));
    expect(diveAt(realSeconds(0) + 640).seconds).toBeCloseTo(realSeconds(640));
  });
});
