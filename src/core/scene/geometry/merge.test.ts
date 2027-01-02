import { BoxGeometry, BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { mergeParts } from './merge';

const CORNERS = 3;
const XYZ = 3;

function triangle(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(CORNERS * XYZ), XYZ));
  return geometry;
}

function vertices(geometry: BufferGeometry): number {
  return geometry.getAttribute('position').count;
}

describe('mergeParts', () => {
  it('returns a single part as it is', () => {
    const part = new BoxGeometry();
    expect(mergeParts([part])).toBe(part);
  });

  it('keeps the index when every part has one', () => {
    const parts = [new BoxGeometry(), new BoxGeometry()];
    const count = vertices(parts[0]) * parts.length;
    const merged = mergeParts(parts);
    expect(merged.index).not.toBeNull();
    expect(vertices(merged)).toBe(count);
  });

  it('drops the index when a part has none', () => {
    const box = new BoxGeometry();
    const corners = box.index?.count ?? 0;
    const merged = mergeParts([box, triangle()]);
    expect(merged.index).toBeNull();
    expect(vertices(merged)).toBe(corners + CORNERS);
  });

  it('keeps only the attributes every part has', () => {
    const merged = mergeParts([new BoxGeometry(), triangle()]);
    expect(Object.keys(merged.attributes)).toEqual(['position']);
  });
});
