import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_SIDE_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'rightAtrium',
  'rightVentricle',
  'tricuspidValve',
  'pulmonaryValve',
  'superiorVenaCava',
  'inferiorVenaCava',
  'pulmonaryArteries',
  'sinusNode',
  'avNode',
  'bundleBranches',
  'venousBlood',
  'septum',
  'wall',
]);

export const PART_INFO = partInfo(PART_IDS, LEFT_SIDE_PARTS);

export { PART_IDS };

export const LABEL_PRIORITY: readonly PartId[] = [
  'leftVentricle',
  'rightVentricle',
  'leftAtrium',
  'rightAtrium',
  'aorta',
  'pulmonaryTrunk',
  'mitralValve',
  'aorticValve',
  'tricuspidValve',
  'pulmonaryValve',
  'sinusNode',
  'avNode',
  'bundleBranches',
  'purkinjeFibres',
  'septum',
  'chordae',
  'superiorVenaCava',
  'inferiorVenaCava',
  'pulmonaryVeins',
  'pulmonaryArteries',
  'archBranches',
  'coronaries',
  'apex',
  'wall',
  'venousBlood',
  'arterialBlood',
];
