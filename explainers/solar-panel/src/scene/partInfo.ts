import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_SIDE_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'sun',
  'roof',
  'frame',
  'glass',
  'cell',
  'backsheet',
  'junctionBox',
  'dcCable',
  'meter',
  'arCoating',
  'junction',
  'rearContact',
]);

export const PART_INFO = partInfo(PART_IDS, LEFT_SIDE_PARTS);

export { PART_IDS };

export const LABEL_PRIORITY: readonly PartId[] = [
  'panel',
  'sun',
  'cell',
  'junction',
  'emitter',
  'base',
  'glass',
  'encapsulant',
  'backsheet',
  'frame',
  'junctionBox',
  'bypassDiode',
  'inverter',
  'finger',
  'busbar',
  'ribbon',
  'pyramids',
  'arCoating',
  'rearContact',
  'dcCable',
  'acCable',
  'connector',
  'meter',
  'roof',
];
