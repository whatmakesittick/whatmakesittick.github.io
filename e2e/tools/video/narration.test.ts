import { describe, expect, it } from 'vitest';
import { alignedWords, estimatedWords } from './narration.ts';

describe('alignedWords', () => {
  it('joins the timed characters into words', () => {
    const characters = [...'A spark.'];
    const words = alignedWords({
      characters,
      character_start_times_seconds: characters.map((_, index) => index / 10),
      character_end_times_seconds: characters.map((_, index) => (index + 1) / 10),
    });
    expect(words).toEqual([
      { text: 'A', start: 0, end: 0.1 },
      { text: 'spark.', start: 0.2, end: 0.8 },
    ]);
  });
});

describe('estimatedWords', () => {
  const words = estimatedWords('One. The piston drops', 4);

  it('fills the whole take without gaps', () => {
    expect(words[0].start).toBe(0);
    expect(words.at(-1)?.end).toBeCloseTo(4);
    expect(words[1].start).toBe(words[0].end);
  });

  it('gives a word that ends a sentence a longer share', () => {
    const [one, the] = words;
    expect(one.end - one.start).toBeGreaterThan(the.end - the.start);
  });
});
