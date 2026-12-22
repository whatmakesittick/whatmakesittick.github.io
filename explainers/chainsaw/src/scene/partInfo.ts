import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'rearHandle',
  'throttleTrigger',
  'starter',
  'intakePort',
  'carburettor',
  'throttleValve',
  'chokeValve',
  'airFilter',
  'fuelTank',
  'pulseLine',
  'crankcase',
  'connectingRod',
  'crankshaft',
  'clutch',
  'oilTank',
  'driveLinks',
  'chainCatcher',
  'log',
  'chips',
  'freshCharge',
]);

const RANKED_FIRST: readonly PartId[] = [
  'bar',
  'chain',
  'cutters',
  'piston',
  'cylinder',
  'sparkPlug',
  'clutch',
  'sprocket',
  'kickbackZone',
  'handGuard',
  'carburettor',
  'exhaustPort',
  'transferPorts',
  'intakePort',
  'crankshaft',
  'crankcase',
  'clutchDrum',
  'chainBrakeBand',
  'depthGauges',
  'driveLinks',
  'barNose',
  'rearHandle',
  'frontHandle',
  'throttleTrigger',
  'powerhead',
];

export const UNDIMMED_PARTS: readonly PartId[] = [
  'log',
  'chips',
  'freshCharge',
  'exhaustGas',
  'oilFlow',
];

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);

const RANKED_LAST: readonly PartId[] = ['fuelCap', 'oilCap'];

export const LABEL_PRIORITY: readonly PartId[] = [
  ...RANKED_FIRST,
  ...PART_IDS.filter((id) => !RANKED_FIRST.includes(id) && !RANKED_LAST.includes(id)),
  ...RANKED_LAST,
];
