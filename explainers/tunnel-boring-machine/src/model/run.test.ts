import { describe, expect, it } from 'vitest';
import { runAt } from './run';

describe('runAt', () => {
  it('opens at the deepest point with the working pressure', () => {
    const run = runAt(0, 'sand', 0.3);
    expect(run.phase).toBe('push');
    expect(run.pressure.faceKpa).toBeCloseTo(1013.4, 1);
    expect(run.thrust.totalMn).toBeCloseTo(222.0, 1);
  });

  it('drains the chamber before the still face', () => {
    const run = runAt(106, 'sand', 0.3);
    expect(run.pressure).toMatchObject({ state: 'released', faceKpa: 0, chamberFill: 0 });
    expect(run.faceCheck).toBe(true);
    expect(run.thrust.totalMn).toBe(0);
    expect(runAt(120, 'sand', 0.3).thrust.totalMn).toBeCloseTo(9.6, 1);
    expect(runAt(140, 'sand', 0.3).pressure.state).toBe('open');
  });

  it('pumps the ground water down with the slurry steps from 10 m', () => {
    expect(runAt(100, 'sand', 0.3).pressure.waterKpa).toBeCloseTo(173.6, 0);
    expect(runAt(103.5, 'sand', 0.3).pressure.waterKpa).toBeCloseTo(173.6 / 3, 0);
    for (const s of [105, 120, 140, 170]) expect(runAt(s, 'sand', 0.3).pressure.waterKpa).toBe(0);
    expect(runAt(106, 'sand', 0.3).pressure.minKpa).toBeGreaterThan(0);
  });

  it('cuts nothing in the shaft, so the thrust falls to 0 as the body leaves the ground', () => {
    expect(runAt(150, 'sand', 0.3).thrust.cuttingMn).toBe(0);
    expect(runAt(150, 'sand', 0.3).thrust.totalMn).toBeGreaterThan(0);
    expect(runAt(170, 'sand', 0.3).thrust.totalMn).toBe(0);
  });

  it('stays finite over the whole run', () => {
    for (let s = 0; s <= 170; s += 0.5) {
      const run = runAt(s, 'clay', 0.3);
      expect(
        Number.isFinite(run.thrust.totalMn + run.pressure.faceKpa + run.headAngle + run.axisY),
      ).toBe(true);
    }
  });
});
