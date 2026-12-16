import { describe, expect, it } from 'vitest';
import { ARMS, BEAM_STRIP, BOOSTER, CATCH, SHIP, TOWER, armFootprint } from './layout';

describe('layout', () => {
  it('hangs each vehicle with its catch points on the beam tops', () => {
    expect(BOOSTER.hangBase + BOOSTER.catchHeight).toBe(CATCH.boosterBeamTop);
    expect(SHIP.hangBase + SHIP.catchHeight).toBe(CATCH.shipBeamTop);
  });

  it('closes the arms half a metre from the hull', () => {
    expect(BEAM_STRIP.inner - BOOSTER.radius).toBeCloseTo(0.5, 9);
    const [inner] = armFootprint(0, 1);
    expect(inner[1]).toBeCloseTo(BEAM_STRIP.inner, 9);
  });

  it('lands each catch point partly on the beam strip', () => {
    expect(Math.min(BOOSTER.catchBlock.outer, BEAM_STRIP.outer) - BEAM_STRIP.inner).toBeCloseTo(
      0.7,
      9,
    );
    expect(Math.min(SHIP.fitting.outer, BEAM_STRIP.outer) - BEAM_STRIP.inner).toBeCloseTo(0.5, 9);
  });

  it('keeps fins and forward flaps above the beam when caught', () => {
    expect(BOOSTER.finHinge - BOOSTER.finDepth / 2 - BOOSTER.catchHeight).toBeCloseTo(1.05, 9);
    expect(SHIP.forwardFlaps.bottom - SHIP.catchHeight).toBe(1);
  });

  it('swings the open arm tips well clear of the catch axis', () => {
    const tip = armFootprint(1, 1)[1];
    expect(tip[1]).toBeGreaterThan(18);
    expect(TOWER.frontX + ARMS.length * Math.cos(ARMS.openAngle)).toBeGreaterThan(1);
  });
});
