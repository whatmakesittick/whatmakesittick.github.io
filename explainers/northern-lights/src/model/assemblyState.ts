import type { AssemblyState, Inputs } from '../ids';
import { arcsAt, burstAt } from './burst';
import { secondsAt } from './clock';
import { ENERGY_STEPS } from './electrons';
import { captureAt } from './eye';
import { filterGain } from './light';
import { ringAt, sunAt } from './ring';
import { NIGHT_STAND_KM, SIDEREAL_DEG, SIDEREAL_DEG_PER_S, WIND_RANGE } from './scale';
import { tailAt } from './tail';
import { siteAt } from './viewing';
import { viewOf } from './views';
import { windAt } from './wind';

export const OPENING: Inputs = {
  sight: 'ground',
  imf: 'south',
  windKms: WIND_RANGE.default,
  kp: null,
  city: 'churchill',
  turned: false,
  energyStep: null,
  filter: 'all',
  standKm: null,
  capture: 'camera',
  exposureStep: null,
  preset: 'curtains',
  view: { lines: false, labels: true },
};

export function siderealAt(seconds: number): number {
  return SIDEREAL_DEG + SIDEREAL_DEG_PER_S * seconds;
}

export function assemblyStateOf(inputs: Inputs, unit: number, playing: boolean): AssemblyState {
  const south = inputs.imf === 'south';
  const seconds = secondsAt(unit);
  const burst = burstAt(unit, south);
  const ring = ringAt(inputs);
  const energyKeV = inputs.energyStep === null ? null : ENERGY_STEPS[inputs.energyStep];
  const standKm = inputs.standKm ?? NIGHT_STAND_KM;
  return {
    unit,
    seconds,
    playing,
    sight: inputs.sight,
    view: viewOf(inputs),
    lines: inputs.view.lines,
    burst,
    arcs: arcsAt(burst),
    light: {
      energyKeV,
      filter: inputs.filter,
      gain: filterGain(inputs.filter, energyKeV ?? burst.energyKeV),
    },
    place: { standKm, site: siteAt(standKm), siderealDeg: siderealAt(seconds) },
    capture: captureAt(inputs, burst.kilorayleigh),
    ring,
    sun: sunAt(ring),
    wind: windAt(inputs.windKms, seconds, south),
    tail: tailAt(unit, seconds, south),
  };
}
