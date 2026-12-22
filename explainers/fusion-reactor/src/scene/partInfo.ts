import type { PartInfo } from '@core/explainer';
import { LEFT_LABEL_PARTS, PART_IDS } from '../ids';
import type { PartId } from '../ids';

export { LABEL_PRIORITY } from '../ids';

export const PART_INFO = Object.fromEntries(
  PART_IDS.map((id): [PartId, PartInfo] => [
    id,
    { labelKey: `parts.${id}`, side: LEFT_LABEL_PARTS.includes(id) ? 'left' : 'right' },
  ]),
) as Record<PartId, PartInfo>;
