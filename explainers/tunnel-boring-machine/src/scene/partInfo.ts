import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

export { LABEL_PRIORITY } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'river',
  'ground',
  'gantries',
  'slurryPipes',
  'shaft',
  'mainDrive',
]);

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);
