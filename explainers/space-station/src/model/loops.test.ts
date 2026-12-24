import { describe, expect, it } from 'vitest';
import type { RepairReading } from '../ids';
import { jointAngle } from './joint';
import { loopsAt } from './loops';
import { CYCLE_UNITS, LOOP_RETURNS, MOMENT_SPANS, PUMP_STOPS } from './phases';
import { BOLTS, CABLES, LINES, REPAIR_KNOTS, repairAt } from './repair';

const UNITS = Array.from({ length: CYCLE_UNITS * 2 + 1 }, (_, i) => i / 2);

describe('coolant loops', () => {
  it('get rid of exactly what comes in before the stop and at the end', () => {
    [0, PUMP_STOPS, 66, 100, CYCLE_UNITS].forEach((unit) => {
      const { heatIn, heatOut } = loopsAt(unit);
      expect(heatOut).toBeCloseTo(heatIn);
    });
  });

  it('leave a gap between heat in and heat out while the crew reacts', () => {
    const { heatIn, heatOut } = loopsAt(52);
    expect(heatIn - heatOut).toBeGreaterThan(20);
  });

  it('never load loop A above its limit or stop its flow', () => {
    UNITS.forEach((unit) => {
      const { starboard } = loopsAt(unit);
      expect(starboard.load).toBeLessThanOrEqual(35);
      expect(starboard.flow).toBe(1);
    });
  });

  it('hold the drawn coolant still while the pump stands', () => {
    const travel = (unit: number) => loopsAt(unit).port.travel;
    expect(travel(LOOP_RETURNS)).toBeCloseTo(travel(60));
    expect(travel(10)).toBeCloseTo(40);
    expect(travel(CYCLE_UNITS)).toBeGreaterThan(travel(LOOP_RETURNS));
  });

  it('keep the water of the dark rack still until loop B is back', () => {
    const { equipmentOff, heatMoved } = MOMENT_SPANS;
    UNITS.filter((unit) => unit >= equipmentOff.end && unit <= LOOP_RETURNS).forEach((unit) => {
      expect(loopsAt(unit).rackWater).toEqual(loopsAt(heatMoved.start).rackWater);
      expect(loopsAt(unit).rackWater.flow).toBe(0);
      expect(loopsAt(unit).equipment).toBe(0);
    });
    expect(loopsAt(PUMP_STOPS).rackWater.flow).toBe(1);
    expect(loopsAt(CYCLE_UNITS).rackWater.flow).toBe(1);
  });
});

describe('repair', () => {
  it('starts and ends with a complete pump module', () => {
    const whole = {
      cablesOn: CABLES,
      linesOn: LINES,
      boltsOn: BOLTS,
      jumperLines: 0,
      jumperBox: 0,
    };
    expect(repairAt(0)).toMatchObject(whole);
    expect(repairAt(CYCLE_UNITS)).toMatchObject(whole);
  });

  it('slides no module while a bolt, line or cable holds it', () => {
    UNITS.forEach((unit) => {
      const { oldSlide, spareSlide, boltsOn, linesOn, cablesOn } = repairAt(unit);
      const isOldMoving = oldSlide > 0 && oldSlide < 1;
      const isSpareMoving = spareSlide > 0 && spareSlide < 1;
      if (isOldMoving || isSpareMoving) expect(boltsOn + linesOn + cablesOn).toBe(0);
    });
  });

  it('keeps its knots in order', () => {
    (Object.keys(REPAIR_KNOTS) as (keyof RepairReading)[]).forEach((key) => {
      const times = REPAIR_KNOTS[key].map(([at]) => at);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
    });
  });
});

describe('radiator joints', () => {
  it('stay parked in the story except for loop A after the stop', () => {
    UNITS.forEach((unit) => expect(jointAngle('port', unit, 'story')).toBe(0));
    [10, 50, 80, 100, 120].forEach((unit) =>
      expect(jointAngle('starboard', unit, 'story')).toBe(0),
    );
    expect(Math.abs(jointAngle('starboard', 64, 'story'))).toBeGreaterThan(20);
  });

  it('stand still during both spacewalks even when set to turn', () => {
    UNITS.filter((unit) => unit >= 75 && unit <= 115).forEach((unit) =>
      expect(jointAngle('port', unit, 'on')).toBeCloseTo(0),
    );
  });
});
