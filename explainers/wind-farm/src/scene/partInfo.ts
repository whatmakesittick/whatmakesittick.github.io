import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'land',
  'foundation',
  'tower',
  'hub',
  'blades',
  'pitchCylinders',
  'mainBearing',
  'mainShaft',
  'yawDrives',
  'sweptArea',
  'streamlinesGroup',
  'farmLand',
  'prevailingWind',
  'windArrows',
  'shearProfile',
  'spacingMarker',
  'accessRoads',
]);

const RANKED_FIRST: readonly PartId[] = [
  'farmTurbines',
  'substation',
  'nacelle',
  'hub',
  'blades',
  'gearbox',
  'generator',
  'wakePlumes',
  'collectorCables',
  'prevailingWind',
  'tower',
  'brakeDisc',
  'mainShaft',
  'mainBearing',
  'converter',
  'pitchCylinders',
];

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);

export const LABEL_PRIORITY: readonly PartId[] = [
  ...RANKED_FIRST,
  ...PART_IDS.filter((id) => !RANKED_FIRST.includes(id)),
];
