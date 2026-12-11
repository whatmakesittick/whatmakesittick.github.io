import { DRIP_RECIPE, WATER } from './recipes';

const RISE_C = DRIP_RECIPE.outletC - DRIP_RECIPE.inletC;

export function dripFlowGps(heaterW: number): number {
  return heaterW / (WATER.specificHeatJPerGK * RISE_C);
}

export function fullPotSeconds(heaterW: number, waterG: number = DRIP_RECIPE.waterG): number {
  return waterG / dripFlowGps(heaterW);
}
