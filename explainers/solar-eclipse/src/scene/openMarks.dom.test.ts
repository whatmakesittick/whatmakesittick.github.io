import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { LabelLayer } from '@core/scene/labels';
import { OPEN_MARK_CLASS, isOpenMark, openTheMarks } from './openMarks';
import { PART_INFO } from './partInfo';

describe('the open marks', () => {
  it('leave what is small to be seen, and only that', () => {
    const labels = new LabelLayer(PART_INFO);
    const anchors = new Map(Object.keys(PART_INFO).map((id) => [id, new Object3D()]));
    labels.attach(anchors);
    openTheMarks(labels);
    anchors.forEach((anchor, id) => {
      const [label] = anchor.children as (Object3D & { element: HTMLElement })[];
      expect(label.element.classList.contains(OPEN_MARK_CLASS), id).toBe(isOpenMark(id));
    });
    expect([...anchors.keys()].filter(isOpenMark)).toEqual(
      expect.arrayContaining(['spot', 'probe', 'pinTarifa', 'pinKyiv', 'venus', 'prominence']),
    );
    expect(isOpenMark('moon')).toBe(false);
    labels.dispose();
  });
});
