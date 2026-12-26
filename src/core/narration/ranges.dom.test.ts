import { beforeEach, describe, expect, it } from 'vitest';
import { positionOf, rangeOf } from './ranges';

const TEXT = 'The dish in front of you is flat. It has no motors.';

function paragraph(): HTMLElement {
  const element = document.querySelector('p');
  if (!element) throw new Error('No paragraph');
  return element;
}

describe('rangeOf', () => {
  beforeEach(() => {
    document.body.innerHTML =
      '<p>The <strong>dish</strong> in front of you is flat. It has <em>no</em> motors.</p>';
  });

  it('reads the same text as the track counted', () => {
    expect(paragraph().textContent).toBe(TEXT);
  });

  it('spans a sentence across inline elements', () => {
    expect(rangeOf(paragraph(), 0, 33)?.toString()).toBe('The dish in front of you is flat.');
    expect(rangeOf(paragraph(), 34, TEXT.length)?.toString()).toBe('It has no motors.');
  });

  it('starts inside an inline element', () => {
    expect(rangeOf(paragraph(), 4, 8)?.toString()).toBe('dish');
  });

  it('has no range past the end of the text', () => {
    expect(rangeOf(paragraph(), 10, TEXT.length + 5)).toBeUndefined();
  });
});

describe('positionOf', () => {
  beforeEach(() => {
    document.body.innerHTML = '<p>The <strong>dish</strong> is flat.</p><p>Other</p>';
  });

  it('counts characters from the start of the block', () => {
    const strong = paragraph().querySelector('strong')?.firstChild;
    const tail = paragraph().lastChild;
    if (!strong || !tail) throw new Error('No text');
    expect(positionOf(paragraph(), strong, 2)).toBe(6);
    expect(positionOf(paragraph(), tail, 4)).toBe(12);
  });

  it('knows nothing about text outside the block', () => {
    const other = document.querySelectorAll('p')[1].firstChild;
    if (!other) throw new Error('No text');
    expect(positionOf(paragraph(), other, 1)).toBeUndefined();
  });
});
