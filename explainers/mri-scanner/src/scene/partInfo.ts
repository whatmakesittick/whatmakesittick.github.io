import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'cover',
  'vacuumVessel',
  'radiationShield',
  'heliumVessel',
  'mainCoils',
  'shieldCoils',
  'table',
  'patient',
  'gradientX',
  'gradientY',
  'gradientZ',
  'spinArrows',
  'mainField',
  'rfWave',
  'fringeLine',
  'room',
]);

const RANKED_FIRST: readonly PartId[] = [
  'netMagnet',
  'screen',
  'headCoil',
  'mainCoils',
  'gradientZ',
  'gradientY',
  'gradientX',
  'bodyCoil',
  'coldHead',
  'bore',
  'echoWave',
  'rfWave',
  'heliumVessel',
  'spinArrows',
];

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);

export const LABEL_PRIORITY: readonly PartId[] = [
  ...RANKED_FIRST,
  ...PART_IDS.filter((id) => !RANKED_FIRST.includes(id)),
];
