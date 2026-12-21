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

type Layer = Exclude<keyof SectionMaterials, 'cut'>;

export const KNEE_SECTION_GROUPS: SectionGroups = {
  motor: 'kneeMotor',
  screw: 'rollerScrew',
  rod: 'actuatorRod',
};

export const HOUSING_CAP: CapTone = ['#6f737a', 1, 0.14];

const { darkSteel, brightRod } = FINISH;
const SHADED = { vertexColors: true } as const;

const LAYERS: Readonly<Record<Layer, readonly [keyof SectionGroups, MaterialFinish, CapTone]>> = {
  stator: ['motor', { ...darkSteel, color: '#4a4f57', roughness: 0.5 }, ['#3a3f47', 1, 0.3]],
  windings: ['motor', { ...darkSteel, color: '#b87333', roughness: 0.34 }, ['#d0783a', 1, 0]],
  rotor: ['motor', { ...darkSteel, ...SHADED, color: '#8a9099' }, ['#aab0b8', 0.85, 0.06]],
  bearings: ['motor', brightRod, ['#c4c8ce', 1, 0]],
  nut: [
    'screw',
    { ...darkSteel, ...SHADED, color: '#9aa9bb', roughness: 0.3 },
    ['#6d8fb5', 0.85, 0.08],
  ],
  roller: ['screw', { ...brightRod, ...SHADED, color: '#efe2bd' }, ['#f3d27a', 1, 0]],
  screw: [
    'screw',
    { ...darkSteel, ...SHADED, color: '#a4abb4', roughness: 0.24 },
    ['#8f969f', 1, 0.1],
  ],
  rod: ['rod', brightRod, ['#eef0f3', 1, 0]],
};

export function sectionMaterials(
  context: PartContext,
  cut: SectionCut,
  groups: SectionGroups,
): SectionMaterials {
  const layers = Object.entries(LAYERS).map(([layer, [group, finish, cap]]) => [
    layer,
    withSection(materialOf(context, groups[group], { ...finish }), cut, cap),
  ]);
  return { cut, ...Object.fromEntries(layers) } as SectionMaterials;
}
