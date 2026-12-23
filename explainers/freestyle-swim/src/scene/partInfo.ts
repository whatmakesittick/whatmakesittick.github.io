import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'hand',
  'forearm',
  'elbow',
  'hips',
  'foot',
  'laneLine',
]);

export const LABEL_PRIORITY: readonly PartId[] = [
  'hand',
  'forearm',
  'elbow',
  'shoulder',
  'head',
  'hips',
  'foot',
  'waterline',
  'laneRope',
  'laneLine',
];

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);
