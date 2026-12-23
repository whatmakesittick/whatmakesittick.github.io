import { describe, expect, it } from 'vitest';
import { joinEngineChunks, splitEngineChunks } from './engineChunks';

const HREFS = ['/assets/three-a1.js', '/assets/scene-b2.js'];

describe('engine chunks', () => {
  it('reads back the chunks it wrote', () => {
    expect(splitEngineChunks(joinEngineChunks(HREFS))).toEqual(HREFS);
  });

  it('reads no chunk from an empty tag', () => {
    expect(splitEngineChunks('')).toEqual([]);
  });
});
