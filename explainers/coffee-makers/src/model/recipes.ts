export const WATER = {
  specificHeatJPerGK: 4.186,
  atmosphereBar: 1.01325,
  roomC: 20,
  hotC: 100,
} as const;

export const MOKA_RECIPE = {
  waterG: 150,
  coffeeG: 15,
  boilerMl: 220,
  airMl: 20,
  funnelMl: 50,
  heldG: 40,
  regularFlowG: 120,
  sputterAddedMl: 8,
  burnerW: 400,
  peakBar: 1.5,
  firstFlowS: 160,
  coffeeAtTopS: 200,
  regularEndS: 295,
  endS: 320,
} as const;

export const MOKA_FINAL_ML =
  MOKA_RECIPE.regularFlowG - MOKA_RECIPE.heldG + MOKA_RECIPE.sputterAddedMl;

export const MOKA_TUBE_END_SHARE =
  (MOKA_RECIPE.waterG - MOKA_RECIPE.regularFlowG) / MOKA_RECIPE.waterG;

export const DRIP_RECIPE = {
  waterG: 1250,
  coffeeG: 75,
  heaterW: 1000,
  inletC: 20,
  outletC: 95,
  bedHoldPerG: 2,
  poolG: 40,
  warmUpS: 30,
  drainS: 48,
  poolBar: 0.004,
  keepWarmHeat: 0.5,
} as const;

export const DRIP_FLOW_GPS =
  DRIP_RECIPE.heaterW / (WATER.specificHeatJPerGK * (DRIP_RECIPE.outletC - DRIP_RECIPE.inletC));

export const DRIP_HELD_G = DRIP_RECIPE.bedHoldPerG * DRIP_RECIPE.coffeeG;

export const DRIP_FINAL_ML = DRIP_RECIPE.waterG - DRIP_HELD_G;

export const ESPRESSO_RECIPE = {
  doseG: 18,
  yieldG: 36,
  brewC: 93,
  peakBar: 9,
  wetStartS: 1,
  bypassOpenS: 6.5,
  peakS: 7,
  firstDropS: 8,
  fullStreamS: 12,
  pumpStopS: 30,
  releaseEndS: 31.5,
  endS: 34,
  dripStream: 0.3,
} as const;
