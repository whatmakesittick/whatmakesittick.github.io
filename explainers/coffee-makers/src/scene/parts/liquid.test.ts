import { BufferGeometry, Float32BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { flowingDown } from './liquid';

const HEIGHTS = [0.1, 0.3, 0.2];

describe('liquid', () => {
  it('counts the stripe position of a solid downward so its flow runs down', () => {
    const corners = HEIGHTS.flatMap((height) => [0, height, 0]);
    const solid = new BufferGeometry().setAttribute(
      'position',
      new Float32BufferAttribute(corners, 3),
    );
    const along = flowingDown(solid).getAttribute('along');
    HEIGHTS.forEach((height, index) => expect(along.getX(index)).toBeCloseTo(-height, 6));
  });
});
