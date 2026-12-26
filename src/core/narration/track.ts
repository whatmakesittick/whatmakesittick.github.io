export const INTRO_CHAPTER = 'intro';
export const INTRO_KEYS = ['meta.title', 'meta.tagline'] as const;
export const NARRATED_BLOCKS = 'h2[data-i18n], p[data-i18n-html], p[data-i18n]';
export const SKIPPED_CLASSES = ['aside', 'chapter-index'] as const;
export const TRACK_FOLDER = 'narration';

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const DIGEST_LENGTH = 8;
const HEX = 16;

export type SentenceSpan = readonly [start: number, end: number, from: number, to: number];

export interface NarratedBlock {
  key: string;
  digest: string;
  sentences: readonly SentenceSpan[];
  english?: readonly number[];
}

export interface NarratedChapter {
  id: string;
  audio: string;
  seconds: number;
  blocks: readonly NarratedBlock[];
}

export interface NarrationTrack {
  voice: string;
  seconds: number;
  chapters: readonly NarratedChapter[];
}

export interface Sentence {
  block: number;
  index: number;
  start: number;
  end: number;
  from: number;
  to: number;
}

export function digest(text: string): string {
  let hash = FNV_OFFSET;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), FNV_PRIME);
  }
  return (hash >>> 0).toString(HEX).padStart(DIGEST_LENGTH, '0');
}

export function trackFile(language: string): string {
  return `${TRACK_FOLDER}/${language}.json`;
}

export function sentencesOf(chapter: NarratedChapter): Sentence[] {
  return chapter.blocks.flatMap((block, blockIndex) =>
    block.sentences.map(([start, end, from, to], index) => ({
      block: blockIndex,
      index,
      start,
      end,
      from,
      to,
    })),
  );
}

export function sentenceAt(sentences: readonly Sentence[], seconds: number): number {
  let found = -1;
  for (let index = 0; index < sentences.length; index += 1) {
    if (sentences[index].from > seconds) break;
    found = index;
  }
  return found;
}

export function isNarrated(classes: Iterable<string>): boolean {
  const skipped: readonly string[] = SKIPPED_CLASSES;
  return ![...classes].some((name) => skipped.includes(name));
}
