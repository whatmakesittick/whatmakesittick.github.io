import { describe, expect, it } from 'vitest';
import { digest } from '../../../src/core/narration/track.ts';
import { notedBlock } from './notes.ts';
import { splitSentences } from './sentences.ts';

const TEXT = 'The dish is 59 cm wide. It weighs 2.9 kg.';
const BLOCK = { key: 'sections.dish.p2', text: TEXT };
const SENTENCES = splitSentences(TEXT, 'en');

describe('notedBlock', () => {
  it('uses the rules of the language when nothing was written by hand', () => {
    expect(notedBlock(BLOCK, SENTENCES, 'en', {})).toEqual({
      spoken: ['The dish is 59 centimetres wide.', 'It weighs 2.9 kilograms.'],
    });
  });

  it('says a sentence the way it was written by hand', () => {
    const notes = {
      [BLOCK.key]: { of: digest(TEXT), say: { 1: 'It weighs almost three kilos.' } },
    };
    expect(notedBlock(BLOCK, SENTENCES, 'en', notes).spoken).toEqual([
      'The dish is 59 centimetres wide.',
      'It weighs almost three kilos.',
    ]);
  });

  it('passes on which sentences say the same as the English ones', () => {
    const notes = { [BLOCK.key]: { of: digest(TEXT), english: [0, 0, 1] } };
    expect(notedBlock(BLOCK, SENTENCES, 'en', notes).english).toEqual([0, 0, 1]);
  });

  it('refuses notes that were written for an older text', () => {
    const notes = { [BLOCK.key]: { of: 'deadbeef', say: { 0: 'Old.' } } };
    expect(() => notedBlock(BLOCK, SENTENCES, 'en', notes)).toThrow('another text');
  });

  it('refuses notes on a sentence the text does not have', () => {
    const spoken = { [BLOCK.key]: { of: digest(TEXT), say: { 2: 'Extra.' } } };
    const matched = { [BLOCK.key]: { of: digest(TEXT), english: [0, 2] } };
    expect(() => notedBlock(BLOCK, SENTENCES, 'en', spoken)).toThrow('a sentence 2');
    expect(() => notedBlock(BLOCK, SENTENCES, 'en', matched)).toThrow('a sentence 2');
  });
});
