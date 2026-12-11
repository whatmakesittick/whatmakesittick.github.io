import { PATH_STEP_IDS } from '../ids';
import type { PartId, PathStepId } from '../ids';

export { PATH_STEP_IDS };

export const PATH_STEP_PARTS: Readonly<Record<PathStepId, readonly PartId[]>> = {
  tank: ['espressoTank'],
  pump: ['espressoPump'],
  opv: ['espressoOpv'],
  boiler: ['espressoBoiler'],
  valve: ['espressoValve'],
  group: ['espressoGroup', 'espressoShowerScreen', 'espressoPuck'],
  cup: ['espressoPortafilter', 'espressoCup'],
};
