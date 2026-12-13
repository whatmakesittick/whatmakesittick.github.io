import type { PartInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

export const LABEL_PRIORITY: readonly PartId[] = [
  'jet',
  'pallet',
  'upperLip',
  'flueSlit',
  'trackers',
  'rollerboard',
  'reservoir',
  'blower',
  'openPipe',
  'stoppedPipe',
  'reedPipe',
  'windChest',
  'keyboard',
  'principal8',
  'gedackt8',
  'trumpet8',
  'octave4',
  'fifteenth2',
  'mixture',
  'slider',
  'channel',
  'weights',
  'trunk',
  'regulator',
  'spring',
  'languid',
  'lowerLip',
  'foot',
  'mouthBody',
  'tongue',
  'stopper',
  'tuningWire',
  'shallot',
  'drawknobs',
  'case',
];

const LEFT_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'case',
  'keyboard',
  'drawknobs',
  'rollerboard',
  'spring',
  'pallet',
  'principal8',
  'octave4',
  'fifteenth2',
  'slider',
  'trunk',
  'regulator',
  'foot',
  'languid',
  'flueSlit',
  'mouthBody',
  'openPipe',
]);

export const PART_INFO: Record<PartId, PartInfo> = Object.fromEntries(
  PART_IDS.map((id) => [
    id,
    { labelKey: `parts.${id}`, side: LEFT_PARTS.has(id) ? 'left' : 'right' },
  ]),
) as Record<PartId, PartInfo>;
