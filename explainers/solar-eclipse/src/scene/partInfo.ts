import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

export const LEFT_LABEL_PARTS: readonly PartId[] = [
  'earth',
  'penumbra',
  'probe',
  'pinTarifa',
  'pinLeon',
  'pinMadrid',
  'trackLast',
  'orbit',
  'moonFebruary',
  'spain',
  'jupiter',
  'mercury',
  'glow',
  'bead',
  'pinkRim',
  'sunDisc',
];

export const PART_INFO = partInfo(PART_IDS, LEFT_LABEL_PARTS);
