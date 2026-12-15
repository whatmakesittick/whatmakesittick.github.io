import { G, LANDING_MASS_T, RAPTOR_SEA_LEVEL_TF } from './constants';

const KG_PER_TONNE = 1000;
const NEWTONS_PER_MEGANEWTON = 1e6;

export interface WeightRange {
  low: number;
  high: number;
}

export function thrustMn(engines: number): number {
  return (engines * RAPTOR_SEA_LEVEL_TF * KG_PER_TONNE * G) / NEWTONS_PER_MEGANEWTON;
}

export function thrustToWeight(engines: number): WeightRange {
  const thrust = engines * RAPTOR_SEA_LEVEL_TF;
  return { low: thrust / LANDING_MASS_T.high, high: thrust / LANDING_MASS_T.low };
}
