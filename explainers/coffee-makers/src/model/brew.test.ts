import { describe, expect, it } from 'vitest';
import { MACHINE_IDS } from '../ids';
import type { MachineId } from '../ids';
import { brewAt, dripPose, espressoPose, mokaPose, posesAt, pressureSamples } from './brew';
import { CYCLE_UNITS } from './playback';
import { DRIP_FINAL_ML, MOKA_FINAL_ML } from './recipes';
import { DRIP_EMPTY_S, unitsAtSeconds } from './timeMap';

const SEAM_UNITS = 0.001;
const STEP_UNITS = 2;

function at(machine: MachineId, seconds: number) {
  return brewAt(machine, unitsAtSeconds(machine, seconds));
}

function loopUnits(): number[] {
  return Array.from({ length: CYCLE_UNITS / STEP_UNITS }, (_, index) => index * STEP_UNITS);
}

describe('moka brew', () => {
  it('stays near the outside air until the water flows at about 70 °C', () => {
    expect(at('moka', 160).pressureBar).toBeCloseTo(0.05);
    expect(at('moka', 160).waterTempC).toBeCloseTo(68.7);
    expect(at('moka', 200).pressureBar).toBeCloseTo(0.1);
  });

  it('reaches about 1.5 bar and 117 °C when 120 g has flowed', () => {
    expect(at('moka', 295).pressureBar).toBeCloseTo(1.5);
    expect(at('moka', 295).waterTempC).toBeCloseTo(117.2);
    expect(at('moka', 295).coffeeMl).toBeCloseTo(80);
    expect(mokaPose(unitsAtSeconds('moka', 295)).boilerWater).toBeCloseTo(0.2);
  });

  it('sends no coffee to the top before the bed is soaked', () => {
    expect(at('moka', 199).coffeeMl).toBe(0);
    expect(at('moka', 319.9).coffeeMl).toBeCloseTo(MOKA_FINAL_ML, 0);
  });
});

describe('drip brew', () => {
  it('empties the reservoir at 422 s', () => {
    expect(dripPose(unitsAtSeconds('drip', DRIP_EMPTY_S)).reservoirWater).toBeCloseTo(0);
    expect(dripPose(unitsAtSeconds('drip', 30)).reservoirWater).toBeCloseTo(1);
  });

  it('pumps about 3.2 g a second once the tube is hot', () => {
    const early = dripPose(unitsAtSeconds('drip', 100)).reservoirWater;
    const late = dripPose(unitsAtSeconds('drip', 200)).reservoirWater;
    expect(((early - late) * 1250) / 100).toBeCloseTo(3.19, 1);
  });

  it('fills the carafe after the bed and pool and drains the pool at the end', () => {
    expect(at('drip', 89).coffeeMl).toBe(0);
    expect(at('drip', DRIP_EMPTY_S).coffeeMl).toBeCloseTo(1060);
    expect(at('drip', 469.9).coffeeMl).toBeCloseTo(DRIP_FINAL_ML, 0);
  });

  it('keeps the push on the bed well under 1 kPa and the water just under boiling', () => {
    loopUnits().forEach((units) => expect(brewAt('drip', units).pressureBar).toBeLessThan(0.005));
    expect(at('drip', 200).waterTempC).toBe(93);
  });
});

describe('espresso brew', () => {
  it('builds slowly, holds about 9 bar and lets go when the pump stops', () => {
    expect(at('espresso', 2).pressureBar).toBeCloseTo(2);
    expect(at('espresso', 7).pressureBar).toBeCloseTo(9);
    expect(at('espresso', 20).pressureBar).toBeCloseTo(9);
    expect(at('espresso', 31.5).pressureBar).toBe(0);
  });

  it('pulls about 36 ml at about 1.2 g a second', () => {
    expect(at('espresso', 7.9).coffeeMl).toBe(0);
    expect(at('espresso', 30).coffeeMl / 30).toBeCloseTo(1.17, 2);
    expect(at('espresso', 33.99).coffeeMl).toBeCloseTo(36, 1);
  });

  it('opens the bypass at full pressure and vents at the release', () => {
    expect(espressoPose(unitsAtSeconds('espresso', 20)).bypass).toBe(1);
    expect(espressoPose(unitsAtSeconds('espresso', 30.2)).venting).toBeGreaterThan(0);
    expect(espressoPose(unitsAtSeconds('espresso', 30.2)).pumpOn).toBe(false);
  });
});

describe('every machine', () => {
  it('keeps every pose share between 0 and 1 over the loop', () => {
    loopUnits().forEach((units) => {
      Object.values(posesAt(units)).forEach((pose) =>
        Object.values(pose).forEach((value) => {
          if (typeof value !== 'number') return;
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(1);
        }),
      );
    });
  });

  it('keeps the pressure continuous across the loop seam', () => {
    MACHINE_IDS.forEach((machine) => {
      const last = brewAt(machine, CYCLE_UNITS - SEAM_UNITS).pressureBar;
      expect(last).toBeCloseTo(brewAt(machine, 0).pressureBar, 2);
    });
    expect(brewAt('espresso', CYCLE_UNITS - SEAM_UNITS).waterTempC).toBe(
      brewAt('espresso', 0).waterTempC,
    );
  });

  it('never loses coffee during a brew', () => {
    MACHINE_IDS.forEach((machine) => {
      let last = 0;
      loopUnits().forEach((units) => {
        const coffee = brewAt(machine, units).coffeeMl;
        expect(coffee).toBeGreaterThanOrEqual(last - 1e-9);
        last = coffee;
      });
    });
  });

  it('samples the pressure curves for the chart from start to end', () => {
    MACHINE_IDS.forEach((machine) => {
      const samples = pressureSamples(machine, 5);
      expect(samples[0]).toEqual([0, 0]);
      expect(samples[samples.length - 1][0]).toBe(CYCLE_UNITS);
    });
  });
});
