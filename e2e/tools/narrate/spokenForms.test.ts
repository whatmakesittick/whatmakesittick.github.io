import { describe, expect, it } from 'vitest';
import { digest } from '../../../src/core/narration/track.ts';
import { splitSentences } from './sentences.ts';
import { spokenSentences } from './spokenForms.ts';

const TEXT = 'The dish is 59 cm wide. It weighs 2.9 kg.';
const BLOCK = { key: 'sections.dish.p2', text: TEXT };
const SENTENCES = splitSentences(TEXT, 'en');

describe('spokenSentences', () => {
  it('uses the rules of the language when nothing was written by hand', () => {
    expect(spokenSentences(BLOCK, SENTENCES, 'en', {})).toEqual([
      'The dish is 59 centimetres wide.',
      'It weighs 2.9 kilograms.',
    ]);
  });

  it('says a sentence the way it was written by hand', () => {
    const forms = {
      [BLOCK.key]: { of: digest(TEXT), say: { 1: 'It weighs almost three kilos.' } },
    };
    expect(spokenSentences(BLOCK, SENTENCES, 'en', forms)).toEqual([
      'The dish is 59 centimetres wide.',
      'It weighs almost three kilos.',
    ]);
  });

  it('refuses a spoken form that was written for an older text', () => {
    const forms = { [BLOCK.key]: { of: 'deadbeef', say: { 0: 'Old.' } } };
    expect(() => spokenSentences(BLOCK, SENTENCES, 'en', forms)).toThrow('another text');
  });

  it('refuses a spoken form for a sentence the text does not have', () => {
    const forms = { [BLOCK.key]: { of: digest(TEXT), say: { 2: 'Extra.' } } };
    expect(() => spokenSentences(BLOCK, SENTENCES, 'en', forms)).toThrow('no sentence 2');
  });
});
