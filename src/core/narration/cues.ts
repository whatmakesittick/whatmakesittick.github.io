import type { NarrationCue, NarrationStep } from './script';
import type { NarratedBlock, NarratedChapter, SentenceSpan } from './track';

const AFTER_SENTENCE_SECONDS = 0.1;

export interface TimedCue {
  time: number;
  hold: boolean;
  repeat: boolean;
  steps: readonly NarrationStep[];
}

export type Translate = (key: string) => string;

export function sentenceNamed(block: NarratedBlock, sentence: number): SentenceSpan | undefined {
  const index = block.english ? block.english.at(sentence) : sentence;
  return index === undefined ? undefined : block.sentences.at(index);
}

function spanAt(spans: readonly SentenceSpan[], position: number): SentenceSpan | undefined {
  return spans.find(([start, end]) => position >= start && position < end);
}

function timeWithin([start, end, from, to]: SentenceSpan, position: number): number {
  const share = end > start ? (position - start) / (end - start) : 0;
  return from + share * (to - from);
}

export function labelTime(
  cue: NarrationCue,
  text: string,
  block: NarratedBlock,
  translate: Translate,
): number | undefined {
  if (cue.at === undefined) return undefined;
  const label = translate(cue.at);
  const [from, to] = regionOf(cue, block) ?? [0, text.length];
  const position = text.toLowerCase().indexOf(label.toLowerCase(), from);
  if (label === '' || position < 0 || position >= to) return undefined;
  const span = spanAt(block.sentences, position);
  return span && timeWithin(span, position);
}

function regionOf(cue: NarrationCue, block: NarratedBlock): SentenceSpan | undefined {
  return cue.sentence === undefined ? undefined : sentenceNamed(block, cue.sentence);
}

function cueTime(
  cue: NarrationCue,
  text: string,
  block: NarratedBlock,
  translate: Translate,
): number | undefined {
  const spoken = labelTime(cue, text, block, translate);
  if (spoken !== undefined) return spoken;
  const span = regionOf(cue, block) ?? block.sentences[0];
  if (!span) return undefined;
  if (cue.after) return span[3] + AFTER_SENTENCE_SECONDS;
  return span[2] + (cue.share ?? 0) * (span[3] - span[2]);
}

export function timedCues(
  chapter: NarratedChapter,
  texts: readonly string[],
  cues: readonly NarrationCue[],
  translate: Translate,
): TimedCue[] {
  const timed = cues.flatMap((cue): TimedCue[] => {
    const index = chapter.blocks.findIndex((block) => block.key === cue.in);
    if (index < 0) return [];
    const time = cueTime(cue, texts[index] ?? '', chapter.blocks[index], translate);
    if (time === undefined) return [];
    const hold = cue.hold ?? false;
    return [{ time, hold, repeat: !hold && (cue.repeat ?? false), steps: cue.steps }];
  });
  return timed.sort((a, b) => a.time - b.time);
}

export function firstCueFrom(cues: readonly TimedCue[], seconds: number): number {
  const index = cues.findIndex((cue) => cue.time >= seconds);
  return index < 0 ? cues.length : index;
}
