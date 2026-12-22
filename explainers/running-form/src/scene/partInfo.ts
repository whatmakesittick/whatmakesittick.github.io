import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'shoulder',
  'arm',
  'elbow',
  'pelvis',
  'hip',
  'heel',
  'road',
]);

export const LABEL_PRIORITY: readonly PartId[] = [
  'knee',
  'heel',
  'shoe',
  'achilles',
  'arch',
  'head',
  'elbow',
  'shoulder',
  'arm',
  'hip',
  'pelvis',
  'thigh',
  'shin',
  'trunk',
  'road',
];

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);
