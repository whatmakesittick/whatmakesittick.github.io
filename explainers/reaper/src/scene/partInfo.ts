import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'sensorBall',
  'noseHump',
  'satelliteDish',
  'losLink',
  'losAntenna',
  'groundStation',
  'runway',
  'target',
  'laserBeam',
  'missile',
]);

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);

export const LABEL_PRIORITY: readonly PartId[] = [
  'sensorBall',
  'hellfire',
  'missile',
  'satLink',
  'losLink',
  'wing',
  'propeller',
  'engine',
  'noseHump',
  'satelliteDish',
  'fuelTank',
  'vTail',
  'target',
  'laserBeam',
  'sensorCone',
  'satellite',
  'losAntenna',
  'groundStation',
  'bombs',
  'pylons',
  'landingGear',
  'ventralFin',
  'fuselage',
  'runway',
];
