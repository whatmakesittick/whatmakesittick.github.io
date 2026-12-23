import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_SIDE_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'crown',
  'stem',
  'windingPinion',
  'crownWheel',
  'ratchetWheel',
  'click',
  'barrel',
  'barrelArbor',
  'mainspring',
  'barrelBridge',
  'thirdWheel',
]);

export const PART_INFO = partInfo(PART_IDS, LEFT_SIDE_PARTS);

export { PART_IDS };

export const LABEL_PRIORITY: readonly PartId[] = [
  'balanceWheel',
  'escapeWheel',
  'palletFork',
  'barrel',
  'mainspring',
  'hairspring',
  'centreWheel',
  'fourthWheel',
  'thirdWheel',
  'crown',
  'regulator',
  'impulseJewel',
  'entryPallet',
  'exitPallet',
  'bankingPins',
  'roller',
  'stud',
  'shockJewel',
  'ratchetWheel',
  'crownWheel',
  'click',
  'barrelArbor',
  'cannonPinion',
  'minuteWheel',
  'hourWheel',
  'jewels',
  'dial',
  'hourHand',
  'minuteHand',
  'secondHand',
  'stem',
  'windingPinion',
  'mainplate',
  'barrelBridge',
  'trainBridge',
  'balanceCock',
  'case',
];
