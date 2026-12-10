import type { MomentId } from '../ids';
import { ESPRESSO_RECIPE, MOKA_RECIPE } from './recipes';
import { DRIP_EMPTY_S, PHASE_RANGES, unitsAtSeconds } from './timeMap';

export const MOMENT_UNITS: Readonly<Record<MomentId, number>> = {
  flowStart: PHASE_RANGES.rise.start,
  espressoPeak: unitsAtSeconds('espresso', ESPRESSO_RECIPE.peakS),
  firstDrop: PHASE_RANGES.brew.start,
  mokaPeak: unitsAtSeconds('moka', MOKA_RECIPE.regularEndS),
  mokaSputter: unitsAtSeconds('moka', MOKA_RECIPE.regularEndS),
  dripLastSlug: unitsAtSeconds('drip', DRIP_EMPTY_S),
  espressoRelease: unitsAtSeconds('espresso', ESPRESSO_RECIPE.pumpStopS),
};
