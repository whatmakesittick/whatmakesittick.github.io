import { describe, expect, it } from 'vitest';
import { captionChunks, chunkAt } from './captions';

const SENTENCE =
  'Radio waves have crests and troughs, just like waves on water, and above the dish they overlap.';

function texts(text: string, limit: number): string[] {
  return captionChunks(text, limit).map(({ start, end }) => text.slice(start, end).trim());
}

describe('captionChunks', () => {
  it('keeps a short sentence whole', () => {
    expect(texts('The delay is tiny.', 40)).toEqual(['The delay is tiny.']);
  });

  it('breaks a long sentence after punctuation where it can', () => {
    expect(texts(SENTENCE, 40)).toEqual([
      'Radio waves have crests and troughs,',
      'just like waves on water,',
      'and above the dish they overlap.',
    ]);
  });

  it('breaks between words when there is no punctuation', () => {
    expect(texts('one two three four five six seven', 12)).toEqual([
      'one two',
      'three four',
      'five six',
      'seven',
    ]);
  });

  it('covers every character once', () => {
    const chunks = captionChunks(SENTENCE, 30);
    expect(chunks[0].start).toBe(0);
    expect(chunks.at(-1)?.end).toBe(SENTENCE.length);
    chunks.slice(1).forEach((chunk, index) => expect(chunk.start).toBe(chunks[index].end));
  });

  it('cuts text without spaces at the limit', () => {
    expect(texts('一二三四五六七八九十', 4)).toEqual(['一二三四', '五六七八', '九十']);
  });
});

describe('chunkAt', () => {
  const chunks = captionChunks(SENTENCE, 40);

  it('follows the voice through the sentence', () => {
    expect(chunkAt(chunks, 0, SENTENCE.length)).toBe(0);
    expect(chunkAt(chunks, 0.5, SENTENCE.length)).toBe(1);
    expect(chunkAt(chunks, 0.9, SENTENCE.length)).toBe(2);
  });

  it('stays on the last chunk after the sentence ends', () => {
    expect(chunkAt(chunks, 1.4, SENTENCE.length)).toBe(2);
    expect(chunkAt(chunks, -0.2, SENTENCE.length)).toBe(0);
  });
});
