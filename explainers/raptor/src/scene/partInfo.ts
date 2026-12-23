import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_SIDE_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'oxygenInlet',
  'oxygenPump',
  'oxygenPreburner',
  'liquidOxygen',
  'oxygenRichGas',
  'actuators',
  'throat',
  'plume',
]);

export const PART_INFO = partInfo(PART_IDS, LEFT_SIDE_PARTS);

export { PART_IDS };

export const LABEL_PRIORITY: readonly PartId[] = [
  'chamber',
  'nozzle',
  'oxygenPump',
  'methanePump',
  'oxygenPreburner',
  'methanePreburner',
  'injector',
  'throat',
  'plume',
  'shockDiamonds',
  'gimbal',
  'coolingChannels',
  'hotGasManifold',
  'oxygenInlet',
  'methaneInlet',
  'actuators',
  'liquidOxygen',
  'liquidMethane',
  'oxygenRichGas',
  'methaneRichGas',
  'booster',
];
