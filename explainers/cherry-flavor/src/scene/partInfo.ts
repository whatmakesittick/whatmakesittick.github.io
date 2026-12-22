import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'tongue',
  'throat',
  'palate',
  'airway',
  'olfactoryBulb',
  'papilla',
  'tasteBud',
  'nerve',
  'iceCrystal',
  'benzaldehyde',
  'hexenal',
  'receptors',
  'neuron',
]);

export const LABEL_PRIORITY: readonly PartId[] = [
  'bite',
  'tongue',
  'smellPatch',
  'palate',
  'nostrils',
  'nasalCavity',
  'airway',
  'throat',
  'spoon',
  'olfactoryBulb',
  'tasteBud',
  'papilla',
  'nerve',
  'melt',
  'iceCrystal',
  'fatDroplet',
  'airBubble',
  'aromaCloud',
  'benzaldehyde',
  'hexenal',
  'linalool',
  'eugenol',
  'ionone',
  'receptors',
  'neuron',
  'mucus',
];

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);
