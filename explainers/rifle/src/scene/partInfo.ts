import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const BELOW_BORE_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'magazine',
  'trigger',
  'grip',
  'stock',
  'cleaningRod',
  'hammer',
  'ejector',
]);

const BORE_REAR_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'primer',
  'firingPin',
  'cartridgeCase',
  'bolt',
  'barrel',
  'hotGas',
]);

export const PART_INFO = partInfo(PART_IDS, [...BELOW_BORE_PARTS, ...BORE_REAR_PARTS]);

export const LABEL_PRIORITY: readonly PartId[] = [
  'bullet',
  'barrel',
  'bolt',
  'carrier',
  'hammer',
  'gasPort',
  'pistonHead',
  'gasBlock',
  'firingPin',
  'cartridgeCase',
  'primer',
  'powder',
  'chamber',
  'spentCase',
  'extractor',
  'ejector',
  'returnSpring',
  'magazine',
  'trunnion',
  'hotGas',
  'muzzle',
  'gasTube',
  'receiver',
  'chargingHandle',
  'selector',
  'trigger',
  'stock',
  'pistonRod',
  'ventHoles',
  'rifling',
  'grip',
  'handguard',
  'rearSight',
  'frontSight',
  'cleaningRod',
];
