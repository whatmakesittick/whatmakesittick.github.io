import type { LabelLayer } from '@core/scene/labels';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { CITY_PINS, PROBE_IDS } from '../ids';
import type { PartId } from '../ids';

export const OPEN_MARK_CLASS = 'scene-label--open';

const OPEN_MARKS: ReadonlySet<string> = new Set<PartId>([
  ...PROBE_IDS,
  ...Object.values(CITY_PINS),
  'pinGillam',
  'pinRankin',
  'polaris',
  'vega',
  'earth',
  'reconnection',
  'station',
  'airliner',
]);

export function isOpenMark(id: string): boolean {
  return OPEN_MARKS.has(id);
}

export function openTheMarks(labels: Pick<LabelLayer, 'anchors'>): void {
  const anchors = labels.anchors();
  OPEN_MARKS.forEach((id) => {
    anchors.get(id)?.children.forEach((child) => {
      if (child instanceof CSS2DObject) child.element.classList.add(OPEN_MARK_CLASS);
    });
  });
}
