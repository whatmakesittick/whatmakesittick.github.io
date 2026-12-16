import { describe, expect, it } from 'vitest';
import { armsAt } from './arms';
import { CATCH } from './layout';

describe('arms', () => {
  it('stay open until the last three seconds and close before contact', () => {
    expect(armsAt(54.9).open).toBe(1);
    expect(armsAt(57.5).open).toBe(0);
    expect(armsAt(98 - 0.1).open).toBe(1);
    expect(armsAt(100.5).open).toBe(0);
  });

  it('hold each vehicle at its own carriage height', () => {
    expect(armsAt(40).beamTop).toBe(CATCH.boosterBeamTop);
    expect(armsAt(90).beamTop).toBe(CATCH.shipBeamTop);
    expect(CATCH.boosterBeamTop - CATCH.shipBeamTop).toBe(21);
  });

  it('reopen and move the carriage while the ship is in orbit', () => {
    const middle = armsAt(70);
    expect(middle.open).toBe(1);
    expect(middle.beamTop).toBeLessThan(CATCH.boosterBeamTop);
    expect(middle.beamTop).toBeGreaterThan(CATCH.shipBeamTop);
  });
});
