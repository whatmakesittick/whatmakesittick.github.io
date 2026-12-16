import type { PartInfo } from '@core/explainer';
import type { LabelSide } from '@core/scene/labelLayout';
import { PART_IDS } from '../ids';
import type { CameraView, PartId } from '../ids';

export { LABEL_PRIORITY } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'booster',
  'arms',
  'carriage',
  'launchMount',
  'path',
  'site',
  'shipFlaps',
  'forceArrows',
]);

type SideOverrides = Readonly<Partial<Record<PartId, LabelSide>>>;

const VIEW_SIDES: Readonly<Partial<Record<CameraView, SideOverrides>>> = {
  towerWide: { booster: 'right', arms: 'right', tower: 'left' },
  armsWide: { arms: 'right' },
};

let viewSides: SideOverrides = {};

export function useViewSides(view: CameraView): void {
  viewSides = VIEW_SIDES[view] ?? {};
}

function labelSide(id: PartId): LabelSide {
  return viewSides[id] ?? (LEFT_PARTS.has(id) ? 'left' : 'right');
}

export const PART_INFO: Record<PartId, PartInfo> = Object.fromEntries(
  PART_IDS.map((id) => [
    id,
    {
      labelKey: `parts.${id}`,
      get side() {
        return labelSide(id);
      },
    },
  ]),
) as Record<PartId, PartInfo>;
