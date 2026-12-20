import type { MaterialFinish } from '@core/scene/materials';
import { FINISH } from '../../finishes';
import { materialOf } from '../context';
import type { MaterialGroup, PartContext } from '../context';
import { withSection } from './cut';
import type { SectionCut } from './cut';
import type { SectionMaterials } from './knee';

export interface SectionGroups {
  readonly motor: MaterialGroup;
  readonly screw: MaterialGroup;
  readonly rod: MaterialGroup;
}

export const KNEE_SECTION_GROUPS: SectionGroups = {
  motor: 'kneeMotor',
  screw: 'rollerScrew',
  rod: 'actuatorRod',
};

const SHADED = { vertexColors: true } as const;

export function sectionMaterials(
  context: PartContext,
  cut: SectionCut,
  groups: SectionGroups,
): SectionMaterials {
  const cutOf = (group: MaterialGroup, finish: MaterialFinish) =>
    withSection(materialOf(context, group, { ...finish }), cut);
  return {
    cut,
    stator: cutOf(groups.motor, { ...FINISH.darkSteel, color: '#4a4f57', roughness: 0.5 }),
    windings: cutOf(groups.motor, { ...FINISH.darkSteel, color: '#b87333', roughness: 0.34 }),
    rotor: cutOf(groups.motor, { ...FINISH.darkSteel, ...SHADED, color: '#8a9099' }),
    bearings: cutOf(groups.motor, FINISH.brightRod),
    nut: cutOf(groups.screw, { ...FINISH.machinedAluminium, ...SHADED, color: '#c9ccd1' }),
    screw: cutOf(groups.screw, { ...FINISH.brightRod, ...SHADED }),
    rod: cutOf(groups.rod, FINISH.brightRod),
  };
}
