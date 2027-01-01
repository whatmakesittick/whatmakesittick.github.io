import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

export const LEFT_LABEL_PARTS: readonly PartId[] = [
  'polaris',
  'solarWind',
  'imf',
  'bowShock',
  'earth',
  'reconnection',
  'p2',
  'p3',
  'pole',
  'pinGillam',
  'pinReykjavik',
  'pinEdinburgh',
  'pinNewYork',
  'height100',
  'height200',
  'height300',
  'airliner',
  'station',
  'arc',
];

export const PART_INFO = partInfo(PART_IDS, LEFT_LABEL_PARTS);

const COME_AND_GO: readonly PartId[] = [
  'reconnection',
  'plasmoid',
  'jet',
  'arc',
  'corona',
  'rays',
  'patch',
];
const COMING_AND_GOING: ReadonlySet<string> = new Set(COME_AND_GO);

export function standsStill(id: string): boolean {
  return !COMING_AND_GOING.has(id);
}

const LEAST_ROOM: readonly PartId[] = ['pole', 'p5'];

export const STILL_PARTS_FIRST: readonly PartId[] = [
  ...new Set([...LEAST_ROOM, ...PART_IDS.filter(standsStill), ...COME_AND_GO]),
];
