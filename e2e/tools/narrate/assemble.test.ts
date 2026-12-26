import { describe, expect, it } from 'vitest';
import { digest } from '../../../src/core/narration/track.ts';
import { PAUSES, assembleChapter } from './assemble.ts';
import { splitSentences } from './sentences.ts';
import { secondsOf, silence } from './wave.ts';
import type { Clip } from './wave.ts';

const RATE = 24_000;
const TITLE = 'The dish';
const TEXT = 'It is flat. It has no motors.';

function clip(seconds: number): Clip {
  return { sampleRate: RATE, samples: silence(seconds, RATE) };
}

describe('assembleChapter', () => {
  const chapter = assembleChapter([
    { key: 'title', text: TITLE, sentences: splitSentences(TITLE, 'en'), clips: [clip(1)] },
    { key: 'p1', text: TEXT, sentences: splitSentences(TEXT, 'en'), clips: [clip(2), clip(3)] },
  ]);

  it('times every sentence, with pauses between sentences and blocks', () => {
    expect(chapter.blocks).toEqual([
      { key: 'title', digest: digest(TITLE), sentences: [[0, 8, 0.25, 1.25]] },
      {
        key: 'p1',
        digest: digest(TEXT),
        sentences: [
          [0, 11, 1.97, 3.97],
          [12, TEXT.length, 4.31, 7.31],
        ],
      },
    ]);
  });

  it('makes audio exactly as long as the times say', () => {
    const total = PAUSES.lead + 1 + PAUSES.block + 2 + PAUSES.sentence + 3 + PAUSES.tail;
    expect(chapter.seconds).toBeCloseTo(total, 3);
    expect(secondsOf(chapter.clip)).toBeCloseTo(total, 3);
  });

  it('refuses clips recorded at different rates', () => {
    const other = { sampleRate: 22_050, samples: silence(1, 22_050) };
    expect(() =>
      assembleChapter([
        { key: 'p1', text: TEXT, sentences: splitSentences(TEXT, 'en'), clips: [clip(1), other] },
      ]),
    ).toThrow('mixed sample rates');
  });

  it('needs something to say', () => {
    expect(() => assembleChapter([])).toThrow('at least one sentence');
  });
});
