import { BufferGeometry, Float32BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import { createSceneTextures } from '@core/scene/textures';
import { Liquid, flowingDown } from './liquid';
import type { LiquidKind } from './liquid';

const HEIGHTS = [0.1, 0.3, 0.2];
const STREAKED = 'coffee-streaks';

function solid(): BufferGeometry {
  const corners = HEIGHTS.flatMap((height) => [0, height, 0]);
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3));
}

function programKey(kind: LiquidKind, flowRate?: number): string {
  const context = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    tracker: new ResourceTracker(),
  };
  const { material } = new Liquid(context, { part: 'espressoCup', kind, half: solid(), flowRate })
    .half;
  return [material].flat()[0].customProgramCacheKey();
}

describe('liquid', () => {
  it('counts the stripe position of a solid downward so its flow runs down', () => {
    const along = flowingDown(solid()).getAttribute('along');
    HEIGHTS.forEach((height, index) => expect(along.getX(index)).toBeCloseTo(-height, 6));
  });

  it('draws flowing coffee with streaks and every other liquid with stripes', () => {
    expect(programKey('coffee', 6)).toContain(STREAKED);
    expect(programKey('coffee')).not.toContain(STREAKED);
    expect(programKey('water', 3)).not.toContain(STREAKED);
  });
});
