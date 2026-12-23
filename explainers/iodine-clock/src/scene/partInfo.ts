import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'mixingBeaker',
  'mixture',
  'stirBar',
  'stirrer',
  'stopwatch',
  'iodate',
  'iodide',
  'iodine',
  'amylose',
  'glucose',
]);

export const LABEL_PRIORITY: readonly PartId[] = [
  'mixture',
  'mixingBeaker',
  'pourBeaker',
  'bisulfiteSolution',
  'pourStream',
  'stirBar',
  'thermometer',
  'stopwatch',
  'stirrer',
  'iodate',
  'bisulfite',
  'iodine',
  'iodide',
  'sulfate',
  'hydrogenIon',
  'polyiodide',
  'amylose',
  'triiodide',
  'glucose',
  'water',
];

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);
