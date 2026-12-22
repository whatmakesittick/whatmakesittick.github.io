import { partInfo } from '@core/explainer';
import { PART_IDS } from '../ids';
import type { PartId } from '../ids';

const LEFT_PARTS: ReadonlySet<PartId> = new Set<PartId>([
  'camera',
  'videoAntenna',
  'motorFrontLeft',
  'motorRearLeft',
  'groundStation',
  'controlLink',
  'crossroads',
  'launchPad',
]);

export const PART_INFO = partInfo(PART_IDS, LEFT_PARTS);

export const LABEL_PRIORITY: readonly PartId[] = [
  'camera',
  'battery',
  'propellers',
  'motorFrontRight',
  'motorFrontLeft',
  'motorRearRight',
  'motorRearLeft',
  'stack',
  'videoAntenna',
  'receiverAntenna',
  'controlLink',
  'videoLink',
  'gpsModule',
  'groundStation',
  'spinArrows',
  'frame',
  'crossroads',
  'launchPad',
];
