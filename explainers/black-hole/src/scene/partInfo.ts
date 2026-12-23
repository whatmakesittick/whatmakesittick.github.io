import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_SIDE_PARTS: ReadonlySet<PartId> = new Set<PartId>(['horizon', 'disc', 'sheetProbe']);

export const PART_INFO = partInfo(PART_IDS, LEFT_SIDE_PARTS);

export { PART_IDS };

export const LABEL_PRIORITY: readonly PartId[] = [
  'probe',
  'horizon',
  'ship',
  'disc',
  'photonSphere',
  'beacon',
  'sheetProbe',
];
