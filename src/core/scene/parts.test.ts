import { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { anchorAt, isShown, namedGroup } from './parts';

describe('scene parts', () => {
  it('names a group and adds it to its parent', () => {
    const parent = new Group();
    const group = namedGroup('arm', parent);
    expect(group.name).toBe('arm');
    expect(group.parent).toBe(parent);
    expect(namedGroup('alone').parent).toBeNull();
  });

  it('counts an object as shown only when every parent is visible', () => {
    const parent = new Group();
    const anchor = anchorAt(parent, 1, 2, 3);
    expect(anchor.position.toArray()).toEqual([1, 2, 3]);
    expect(isShown(anchor)).toBe(true);
    parent.visible = false;
    expect(isShown(anchor)).toBe(false);
  });
});
