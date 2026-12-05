import type { PartInfo } from '@core/explainer';
import type { LabelSide } from '@core/scene/labelLayout';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

export const LABEL_PRIORITY: readonly PartId[] = [
  'squid',
  'blowhole',
  'phonicLips',
  'spermacetiOrgan',
  'junk',
  'airSacs',
  'lungs',
  'ribcage',
  'heart',
  'flukes',
  'eye',
  'lowerJaw',
  'flippers',
  'skull',
  'spine',
  'calf',
  'babysitter',
];

const LABEL_SIDES: Readonly<Record<PartId, LabelSide>> = {
  blowhole: 'left',
  eye: 'left',
  flippers: 'left',
  lowerJaw: 'left',
  calf: 'left',
  babysitter: 'left',
  flukes: 'right',
  spine: 'right',
  ribcage: 'right',
  skull: 'right',
  squid: 'right',
  spermacetiOrgan: 'left',
  phonicLips: 'right',
  junk: 'left',
  airSacs: 'right',
  lungs: 'left',
  heart: 'right',
};

export const PART_INFO: Record<PartId, PartInfo> = Object.fromEntries(
  PART_IDS.map((id) => [id, { labelKey: `parts.${id}`, side: LABEL_SIDES[id] }]),
) as Record<PartId, PartInfo>;
