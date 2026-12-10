import { describe, expect, it } from 'vitest';
import {
  DRIP_FINAL_ML,
  DRIP_FLOW_GPS,
  DRIP_HELD_G,
  ESPRESSO_RECIPE,
  MOKA_FINAL_ML,
  MOKA_RECIPE,
  MOKA_TUBE_END_SHARE,
} from './recipes';

describe('recipes', () => {
  it('fills the moka pot as Navarini did', () => {
    expect(MOKA_RECIPE.waterG / MOKA_RECIPE.coffeeG).toBe(10);
    expect(MOKA_RECIPE.boilerMl - MOKA_RECIPE.waterG - MOKA_RECIPE.funnelMl).toBe(
      MOKA_RECIPE.airMl,
    );
    expect(MOKA_FINAL_ML).toBe(88);
    expect(MOKA_TUBE_END_SHARE).toBeCloseTo(0.2);
  });

  it('heats about 3.2 g of water a second at 1000 W', () => {
    expect(DRIP_FLOW_GPS).toBeCloseTo(3.185, 3);
    expect(DRIP_HELD_G).toBe(150);
    expect(DRIP_FINAL_ML).toBe(1100);
  });

  it('pulls a modern double', () => {
    expect(ESPRESSO_RECIPE.yieldG / ESPRESSO_RECIPE.doseG).toBe(2);
    expect(ESPRESSO_RECIPE.pumpStopS).toBeGreaterThanOrEqual(25);
    expect(ESPRESSO_RECIPE.pumpStopS).toBeLessThanOrEqual(32);
  });
});
