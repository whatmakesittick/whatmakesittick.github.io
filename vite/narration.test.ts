import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { narrationSeconds } from './narration.ts';

const directory = mkdtempSync(join(tmpdir(), 'narration-'));

afterAll(() => rmSync(directory, { recursive: true }));

describe('narrationSeconds', () => {
  it('finds nothing in an explainer without recordings', () => {
    expect(narrationSeconds(directory, ['en', 'uk'])).toEqual({});
  });

  it('reads the length of every recorded language, in whole seconds', () => {
    mkdirSync(join(directory, 'public', 'narration'), { recursive: true });
    writeFileSync(
      join(directory, 'public', 'narration', 'en.json'),
      JSON.stringify({ voice: 'test', seconds: 780.605, chapters: [] }),
    );
    expect(narrationSeconds(directory, ['en', 'uk'])).toEqual({ en: 781 });
  });
});
