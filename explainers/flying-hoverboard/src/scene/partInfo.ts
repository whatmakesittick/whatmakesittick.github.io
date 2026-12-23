import { partInfo } from '@core/explainer';
import { LEFT_LABEL_PART_IDS, PART_IDS } from '../ids';
import type { PartId } from '../ids';

export { LABEL_PRIORITY } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set(LEFT_LABEL_PART_IDS);

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);
