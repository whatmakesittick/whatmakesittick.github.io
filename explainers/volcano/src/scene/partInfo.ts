import { partInfo } from '@core/explainer';
import { LEFT_LABEL_PARTS, PART_IDS } from '../ids';
import type { PartId } from '../ids';

const FREE_ON_THE_RIGHT: readonly PartId[] = ['eiffel'];

export const PART_INFO = partInfo(
  PART_IDS,
  LEFT_LABEL_PARTS.filter((part) => !FREE_ON_THE_RIGHT.includes(part)),
);
