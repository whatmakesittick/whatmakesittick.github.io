import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';
import { LEFT_LABEL_PARTS } from '../model';

const LEFT_TOO: readonly PartId[] = ['engine2062', 'propellant', 'star', 'nozzle', 'cabin'];

const RIGHT_INSTEAD: readonly PartId[] = ['engine2047', 'heatShield', 'earth'];

const LEFT_PARTS: readonly PartId[] = [
  ...LEFT_LABEL_PARTS.filter((part) => !RIGHT_INSTEAD.includes(part)),
  ...LEFT_TOO,
];

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);
