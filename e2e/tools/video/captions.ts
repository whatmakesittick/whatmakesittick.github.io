import { MILLISECONDS_PER_SECOND } from './storyboard.ts';
import type { Cue, Storyboard, Word } from './storyboard.ts';

const MAX_CAPTION_CHARACTERS = 84;
const MAX_PHRASE_WORDS = 3;
const MAX_PHRASE_CHARACTERS = 18;
export const PHRASE_END = /[.,:;!?]$/;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

function clock(seconds: number): string {
  const total = Math.round(seconds * MILLISECONDS_PER_SECOND);
  const milliseconds = total % MILLISECONDS_PER_SECOND;
  const wholeSeconds = Math.floor(total / MILLISECONDS_PER_SECOND);
  const minutes = Math.floor(wholeSeconds / SECONDS_PER_MINUTE);
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  return [
    pad(hours, 2),
    pad(minutes % MINUTES_PER_HOUR, 2),
    `${pad(wholeSeconds % SECONDS_PER_MINUTE, 2)},${pad(milliseconds, 3)}`,
  ].join(':');
}

interface Phrase {
  start: number;
  end: number;
  words: Word[];
}

function textOf(words: readonly Word[]): string {
  return words.map((word) => word.text).join(' ');
}

function phrases(cue: Cue, groups: (words: Word[]) => Word[][]): Phrase[] {
  const spoken = cue.words.map(({ text, start, end }) => ({
    text,
    start: cue.start + start,
    end: cue.start + end,
  }));
  const grouped = groups(spoken);
  return grouped.map((words, index) => ({
    words,
    start: words[0].start,
    end: grouped[index + 1]?.[0].start ?? cue.start + cue.seconds,
  }));
}

function balancedLines(words: Word[]): Word[][] {
  const length = textOf(words).length;
  const count = Math.ceil(length / MAX_CAPTION_CHARACTERS);
  const target = length / count;
  const lines: Word[][] = [];
  for (const word of words) {
    const last = lines.at(-1);
    const full = last === undefined || (textOf(last).length >= target && lines.length < count);
    if (full) lines.push([word]);
    else last.push(word);
  }
  return lines;
}

export function subtitles(cues: readonly Cue[]): string {
  return cues
    .flatMap((cue) => phrases(cue, balancedLines))
    .map(
      ({ start, end, words }, index) =>
        `${index + 1}\n${clock(start)} --> ${clock(end)}\n${textOf(words)}\n`,
    )
    .join('\n');
}

export function chapterList(storyboard: Storyboard): string {
  return storyboard.shots
    .filter((shot) => shot.chapter)
    .map((shot) => {
      const seconds = Math.floor(shot.start);
      const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
      return `${minutes}:${pad(seconds % SECONDS_PER_MINUTE, 2)} ${shot.chapter}`;
    })
    .join('\n');
}

export interface CaptionState {
  words: string[];
  active: number;
}

function shortPhrases(words: Word[]): Word[][] {
  const groups: Word[][] = [];
  let closed = true;
  for (const word of words) {
    const last = groups.at(-1);
    const fits =
      last !== undefined &&
      !closed &&
      last.length < MAX_PHRASE_WORDS &&
      textOf([...last, word]).length <= MAX_PHRASE_CHARACTERS;
    if (fits) last.push(word);
    else groups.push([word]);
    closed = PHRASE_END.test(word.text);
  }
  return groups;
}

export function phrasesOf(cues: readonly Cue[]): Phrase[] {
  return cues.flatMap((cue) => phrases(cue, shortPhrases));
}

export function captionAt(phrases: readonly Phrase[], time: number): CaptionState | null {
  const phrase = phrases.find((candidate) => time >= candidate.start && time < candidate.end);
  if (!phrase) return null;
  const spoken = phrase.words.findLastIndex((word) => time >= word.start);
  return { words: phrase.words.map((word) => word.text), active: Math.max(0, spoken) };
}
