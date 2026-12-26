import { describe, expect, it } from 'vitest';
import { firstCueFrom, timedCues } from './cues';
import type { NarrationCue } from './script';
import type { NarratedChapter } from './track';

const FIRST = 'Press 1 antenna.';
const SECOND = 'Then press 4 antennas and watch.';
const TEXT = `${FIRST} ${SECOND}`;
const SECOND_START = FIRST.length + 1;
const LABELS: Record<string, string> = { one: '1 antenna', few: '4 antennas', none: 'Missing' };
const CHAPTER: NarratedChapter = {
  id: 'dish',
  audio: 'en/dish.m4a',
  seconds: 12,
  blocks: [
    { key: 'title', digest: '', sentences: [[0, 5, 0.25, 1]] },
    {
      key: 'p1',
      digest: '',
      sentences: [
        [0, FIRST.length, 2, 4],
        [SECOND_START, TEXT.length, 5, 9],
      ],
    },
  ],
};
const PRESS = [{ press: 'antennas', value: 'one' }] as const;

function times(cues: readonly NarrationCue[]): number[] {
  return timedCues(CHAPTER, ['Title', TEXT], cues, (key) => LABELS[key] ?? key).map(
    (cue) => cue.time,
  );
}

describe('timedCues', () => {
  it('starts a cue with its sentence', () => {
    expect(times([{ in: 'p1', sentence: 1, steps: PRESS }])).toEqual([5]);
    expect(times([{ in: 'p1', steps: PRESS }])).toEqual([2]);
  });

  it('counts sentences from the end too', () => {
    expect(times([{ in: 'p1', sentence: -1, steps: PRESS }])).toEqual([5]);
  });

  it('counts the English sentences where a translation says which ones match', () => {
    const [title, paragraph] = CHAPTER.blocks;
    const translated = { ...CHAPTER, blocks: [title, { ...paragraph, english: [0, 0, 1] }] };
    const time = (sentence: number) =>
      timedCues(
        translated,
        ['Title', TEXT],
        [{ in: 'p1', sentence, steps: PRESS }],
        (key) => key,
      )[0].time;
    expect([0, 1, 2, -1].map(time)).toEqual([2, 2, 5, 5]);
  });

  it('moves a cue into its sentence by a share of it', () => {
    expect(times([{ in: 'p1', sentence: 1, share: 0.5, steps: PRESS }])).toEqual([7]);
  });

  it('waits for the end of the sentence when asked to', () => {
    expect(times([{ in: 'p1', sentence: 0, after: true, steps: PRESS }])).toEqual([4.1]);
  });

  it('fires where the voice reaches the label of a control', () => {
    const [one, few] = times([
      { in: 'p1', at: 'one', steps: PRESS },
      { in: 'p1', at: 'few', steps: PRESS },
    ]);
    expect(one).toBeCloseTo(2 + (6 / FIRST.length) * 2);
    expect(few).toBeCloseTo(5 + (11 / SECOND.length) * 4);
  });

  it('falls back to the sentence when the text does not name the label', () => {
    expect(times([{ in: 'p1', sentence: 1, at: 'none', steps: PRESS }])).toEqual([5]);
    expect(times([{ in: 'p1', sentence: 1, at: 'one', steps: PRESS }])).toEqual([5]);
  });

  it('drops cues for blocks the chapter does not have and sorts the rest', () => {
    expect(
      times([
        { in: 'p1', sentence: 1, steps: PRESS },
        { in: 'p9', steps: PRESS },
        { in: 'title', steps: PRESS },
      ]),
    ).toEqual([0.25, 5]);
  });

  it('repeats only cues that do not hold the voice', () => {
    const [held, looped] = timedCues(
      CHAPTER,
      ['Title', TEXT],
      [
        { in: 'title', hold: true, repeat: true, steps: PRESS },
        { in: 'p1', repeat: true, steps: PRESS },
      ],
      (key) => key,
    );
    expect(held).toMatchObject({ hold: true, repeat: false });
    expect(looped).toMatchObject({ hold: false, repeat: true });
  });
});

describe('firstCueFrom', () => {
  const cues = timedCues(
    CHAPTER,
    ['Title', TEXT],
    [
      { in: 'title', steps: PRESS },
      { in: 'p1', sentence: 1, steps: PRESS },
    ],
    (key) => key,
  );

  it('finds the next cue to fire after a jump', () => {
    expect(firstCueFrom(cues, 0)).toBe(0);
    expect(firstCueFrom(cues, 3)).toBe(1);
    expect(firstCueFrom(cues, 5)).toBe(1);
    expect(firstCueFrom(cues, 6)).toBe(2);
  });
});
