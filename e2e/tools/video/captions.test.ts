import { describe, expect, it } from 'vitest';
import { captionAt, chapterList, phrasesOf, subtitles } from './captions.ts';
import { estimatedWords } from './narration.ts';
import { parseScript, timeShots } from './storyboard.ts';
import type { Cue } from './storyboard.ts';

function cue(text: string, start: number, seconds: number): Cue {
  return { file: 'take.mp3', start, seconds, words: estimatedWords(text, seconds) };
}

describe('phrasesOf', () => {
  const phrases = phrasesOf([cue('One. The piston drops and pulls in air.', 1, 4)]);
  const texts = phrases.map((phrase) => phrase.words.map((word) => word.text).join(' '));

  it('ends a phrase at punctuation and keeps phrases short', () => {
    expect(texts).toEqual(['One.', 'The piston drops', 'and pulls in', 'air.']);
  });

  it('runs each phrase until the next one starts', () => {
    expect(phrases[0].start).toBe(1);
    expect(phrases[0].end).toBe(phrases[1].start);
    expect(phrases.at(-1)?.end).toBe(5);
  });
});

describe('captionAt', () => {
  const phrases = phrasesOf([cue('The piston drops.', 1, 3)]);

  it('shows nothing outside the speech', () => {
    expect(captionAt(phrases, 0.5)).toBeNull();
    expect(captionAt(phrases, 4)).toBeNull();
  });

  it('marks the word being spoken', () => {
    expect(captionAt(phrases, 1)).toEqual({ words: ['The', 'piston', 'drops.'], active: 0 });
    expect(captionAt(phrases, 3.9)?.active).toBe(2);
  });
});

describe('subtitles', () => {
  it('numbers the cues and writes clock times', () => {
    expect(subtitles([cue('Hello there.', 1.5, 2)])).toBe(
      '1\n00:00:01,500 --> 00:00:03,500\nHello there.\n',
    );
  });

  it('splits a long line into balanced parts', () => {
    const text =
      'The piston comes back up and squeezes the charge into a small space, and then it waits for the spark.';
    const lines = subtitles([cue(text, 0, 6)])
      .split('\n')
      .filter((line) => /[a-z]/.test(line));
    expect(lines).toHaveLength(2);
    expect(Math.abs(lines[0].length - lines[1].length)).toBeLessThan(20);
  });
});

describe('chapterList', () => {
  it('lists the shots that open a chapter with their start time', () => {
    const storyboard = timeShots(
      parseScript({
        slug: 'engine',
        shots: [
          { id: 'one', seconds: 70, chapter: 'One cylinder' },
          { id: 'two', seconds: 5 },
          { id: 'three', seconds: 5, chapter: 'Four cylinders' },
        ],
      }),
      new Map(),
      60,
    );
    expect(chapterList(storyboard)).toBe('0:00 One cylinder\n1:15 Four cylinders');
  });
});
