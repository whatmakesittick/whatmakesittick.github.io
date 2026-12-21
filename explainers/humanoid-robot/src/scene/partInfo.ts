import type { PartInfo } from '@core/explainer';
import type { LabelSide } from '@core/scene/labelLayout';
import { LEFT_LABEL_PARTS, PART_IDS } from '../ids';
import type { CameraView, PartId } from '../ids';

export { LABEL_PRIORITY } from '../ids';

type SideOverrides = Readonly<Partial<Record<PartId, LabelSide>>>;

export const VIEW_SIDES: Readonly<Partial<Record<CameraView, SideOverrides>>> = {
  walkSide: { toe: 'right', foot: 'left', centreOfMass: 'left' },
  kneeSection: {
    kneeMotor: 'left',
    rollerScrew: 'left',
    actuatorRod: 'left',
    kneeLinkage: 'left',
    spareActuator: 'right',
  },
  forearmClose: {
    forearmActuators: 'left',
    cables: 'right',
    wristActuator: 'left',
    fingertips: 'right',
  },
  bayClose: { kneeBay: 'right', spareActuator: 'left', fingertips: 'left', head: 'left' },
  openBody: { kneeBay: 'left' },
  awakening: { lightStrip: 'right', spareActuator: 'right', battery: 'right' },
  robotEye: { kneeBay: 'left' },
};

let viewSides: SideOverrides = {};

export function useViewSides(view: CameraView): void {
  viewSides = VIEW_SIDES[view] ?? {};
}

export function labelSide(id: PartId): LabelSide {
  return viewSides[id] ?? (LEFT_LABEL_PARTS.includes(id) ? 'left' : 'right');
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
