import { beforeEach, describe, expect, it } from 'vitest';
import { engineChunks, fetchEngine, savesData } from './warmEngine';

const THREE = '/assets/three-a1.js';
const SCENE = '/assets/scene-b2.js';

function links(): HTMLLinkElement[] {
  return [...document.head.querySelectorAll('link')];
}

describe('warmEngine', () => {
  beforeEach(() => {
    document.head.innerHTML = `<meta name="engine-chunks" content="${THREE} ${SCENE}">`;
  });

  it('reads the engine chunks the build wrote into the page', () => {
    expect(engineChunks(document)).toEqual([THREE, SCENE]);
  });

  it('reads no chunk on a page without the tag', () => {
    document.head.innerHTML = '';
    expect(engineChunks(document)).toEqual([]);
    fetchEngine(document, 'prefetch');
    expect(links()).toEqual([]);
  });

  it('adds one link per chunk, in the request mode of the module scripts', () => {
    fetchEngine(document, 'prefetch');
    expect(links().map((link) => link.getAttribute('href'))).toEqual([THREE, SCENE]);
    for (const link of links()) {
      expect(link.rel).toBe('prefetch');
      expect(link.getAttribute('as')).toBe('script');
      expect(link.getAttribute('crossorigin')).toBe('anonymous');
    }
  });

  it('uses the relation it is given, for a browser without prefetch', () => {
    fetchEngine(document, 'modulepreload');
    expect(links().map((link) => link.rel)).toEqual(['modulepreload', 'modulepreload']);
  });
});

describe('savesData', () => {
  it('holds back for a reader on data saver or a slow connection', () => {
    expect(savesData({ saveData: true, effectiveType: '4g' })).toBe(true);
    expect(savesData({ effectiveType: '2g' })).toBe(true);
    expect(savesData({ effectiveType: 'slow-2g' })).toBe(true);
  });

  it('goes ahead on a fast connection or when the browser gives no hint', () => {
    expect(savesData({ saveData: false, effectiveType: '4g' })).toBe(false);
    expect(savesData({ effectiveType: '3g' })).toBe(false);
    expect(savesData(undefined)).toBe(false);
  });
});
