import { describe, expect, it } from 'vitest';
import { splitSentences } from './sentences.ts';

describe('splitSentences', () => {
  it('splits a paragraph and remembers where each sentence sits', () => {
    const text = 'The delay is tiny. And why so many antennas? Press 1 antenna.';
    const sentences = splitSentences(text, 'en');
    expect(sentences.map((sentence) => sentence.text)).toEqual([
      'The delay is tiny.',
      'And why so many antennas?',
      'Press 1 antenna.',
    ]);
    sentences.forEach(({ start, end, text: sentence }) =>
      expect(text.slice(start, end)).toBe(sentence),
    );
  });

  it('keeps numbers with a decimal point and a unit in one sentence', () => {
    const text = 'Going up takes 3.2 ms, but 35,786 km takes 239 ms. Nothing is faster.';
    expect(splitSentences(text, 'en')).toHaveLength(2);
  });

  it('splits other languages by their own rules', () => {
    expect(splitSentences('Тарілка пласка. Вона не має моторів.', 'uk')).toHaveLength(2);
    expect(splitSentences('天线是平的。它没有电机。', 'zh')).toHaveLength(2);
  });

  it('has no sentences in an empty text', () => {
    expect(splitSentences('  ', 'en')).toEqual([]);
  });
});
