import type { MaterialFinish } from '@core/scene/materials';
import { FINISH } from '../../finishes';
import { materialOf } from '../context';
import type { MaterialGroup, PartContext } from '../context';
import { withSection } from './cut';
import type { CapTone, SectionCut } from './cut';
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

export const CAP = {
  housing: { tone: '#6f737a', mix: 1, hatch: 0.14 },
  stator: { tone: '#3a3f47', mix: 1, hatch: 0.3 },
  windings: { tone: '#d0783a', mix: 1, hatch: 0 },
  rotor: { tone: '#aab0b8', mix: 0.85, hatch: 0.06 },
  bearings: { tone: '#c4c8ce', mix: 1, hatch: 0 },
  nut: { tone: '#6d8fb5', mix: 0.85, hatch: 0.08 },
  roller: { tone: '#f3d27a', mix: 1, hatch: 0 },
  screw: { tone: '#8f969f', mix: 1, hatch: 0.1 },
  rod: { tone: '#eef0f3', mix: 1, hatch: 0 },
} as const satisfies Record<string, CapTone>;

export function sectionMaterials(
  context: PartContext,
  cut: SectionCut,
  groups: SectionGroups,
): SectionMaterials {
  const cutOf = (group: MaterialGroup, finish: MaterialFinish, cap: CapTone) =>
    withSection(materialOf(context, group, { ...finish }), cut, cap);
  return {
    cut,
    stator: cutOf(
      groups.motor,
      { ...FINISH.darkSteel, color: '#4a4f57', roughness: 0.5 },
      CAP.stator,
    ),
    windings: cutOf(
      groups.motor,
      { ...FINISH.darkSteel, color: '#b87333', roughness: 0.34 },
      CAP.windings,
    ),
    rotor: cutOf(groups.motor, { ...FINISH.darkSteel, ...SHADED, color: '#8a9099' }, CAP.rotor),
    bearings: cutOf(groups.motor, FINISH.brightRod, CAP.bearings),
    nut: cutOf(
      groups.screw,
      { ...FINISH.darkSteel, ...SHADED, color: '#9aa9bb', roughness: 0.3 },
      CAP.nut,
    ),
    roller: cutOf(groups.screw, { ...FINISH.brightRod, ...SHADED, color: '#efe2bd' }, CAP.roller),
    screw: cutOf(
      groups.screw,
      { ...FINISH.darkSteel, ...SHADED, color: '#a4abb4', roughness: 0.24 },
      CAP.screw,
    ),
    rod: cutOf(groups.rod, FINISH.brightRod, CAP.rod),
  };
}
