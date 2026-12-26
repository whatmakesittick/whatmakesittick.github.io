import { describe, expect, it } from 'vitest';
import { digest, isNarrated, sentenceAt, sentencesOf, trackFile } from './track';
import type { NarratedChapter } from './track';

const CHAPTER: NarratedChapter = {
  id: 'dish',
  audio: 'en/dish.0a1b2c3d.m4a',
  seconds: 9,
  blocks: [
    { key: 'sections.dish.title', digest: '00000000', sentences: [[0, 8, 0.25, 1.5]] },
    {
      key: 'sections.dish.p1',
      digest: '00000000',
      sentences: [
        [0, 20, 2.2, 4],
        [21, 40, 4.3, 8.5],
      ],
    },
  ],
};

describe('digest', () => {
  it('gives the same eight characters for the same text', () => {
    expect(digest('The dish is flat.')).toBe(digest('The dish is flat.'));
    expect(digest('The dish is flat.')).toMatch(/^[0-9a-f]{8}$/);
  });

  it('changes when one character changes', () => {
    expect(digest('The dish is flat.')).not.toBe(digest('The dish is flat!'));
  });
});

describe('trackFile', () => {
  it('names the track of a language inside the narration folder', () => {
    expect(trackFile('uk')).toBe('narration/uk.json');
  });
});

describe('sentencesOf', () => {
  it('lists the sentences of all blocks in spoken order', () => {
    expect(sentencesOf(CHAPTER)).toEqual([
      { block: 0, index: 0, start: 0, end: 8, from: 0.25, to: 1.5 },
      { block: 1, index: 0, start: 0, end: 20, from: 2.2, to: 4 },
      { block: 1, index: 1, start: 21, end: 40, from: 4.3, to: 8.5 },
    ]);
  });
});

describe('sentenceAt', () => {
  const sentences = sentencesOf(CHAPTER);

  it('is before the first sentence during the lead-in', () => {
    expect(sentenceAt(sentences, 0.1)).toBe(-1);
  });

  it('keeps a sentence through the pause that follows it', () => {
    expect(sentenceAt(sentences, 1.9)).toBe(0);
    expect(sentenceAt(sentences, 2.2)).toBe(1);
    expect(sentenceAt(sentences, 60)).toBe(2);
  });
});

describe('isNarrated', () => {
  it('leaves out the asides and the chapter numbers', () => {
    expect(isNarrated(['aside'])).toBe(false);
    expect(isNarrated(['chapter-index'])).toBe(false);
    expect(isNarrated([])).toBe(true);
  });
});
