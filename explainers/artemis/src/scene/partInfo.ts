import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';
import { LEFT_LABEL_PARTS } from '../model';

const ENGINES_ON_THE_LEFT: readonly PartId[] = ['engine2059', 'engine2062'];

const LEFT_PARTS: readonly PartId[] = [
  ...LEFT_LABEL_PARTS.filter((part) => !part.startsWith('engine2')),
  ...ENGINES_ON_THE_LEFT,
];

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);
