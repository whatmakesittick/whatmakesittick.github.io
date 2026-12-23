import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_SIDE_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'pumps',
  'electrons',
  'oxygen',
  'matrix',
  'intermembraneSpace',
  'cRing',
  'alphaSubunits',
  'looseSite',
  'adpPhosphate',
  'protons',
]);

export const PART_INFO = partInfo(PART_IDS, LEFT_SIDE_PARTS);

export { PART_IDS };

export const LABEL_PRIORITY: readonly PartId[] = [
  'cRing',
  'centralStalk',
  'betaSubunits',
  'peripheralStalk',
  'subunitA',
  'openSite',
  'looseSite',
  'tightSite',
  'atp',
  'adpPhosphate',
  'protons',
  'pumps',
  'oxygen',
  'electrons',
  'matrix',
  'intermembraneSpace',
  'membrane',
  'alphaSubunits',
  'neighbourMotors',
];
