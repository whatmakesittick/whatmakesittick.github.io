import type { PartInfo } from '@core/explainer';
import { LEFT_LABEL_PART_IDS, PART_IDS } from '../ids';
import type { PartId } from '../ids';

export { LABEL_PRIORITY } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set(LEFT_LABEL_PART_IDS);

export const PART_INFO: Record<PartId, PartInfo> = Object.fromEntries(
  PART_IDS.map((id) => [
    id,
    { labelKey: `parts.${id}`, side: LEFT_PARTS.has(id) ? 'left' : 'right' },
  ]),
) as Record<PartId, PartInfo>;
