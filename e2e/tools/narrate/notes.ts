import { existsSync, readFileSync } from 'node:fs';
import { digest } from '../../../src/core/narration/track.ts';
import type { BlockText } from './blocks.ts';
import type { TextSpan } from './sentences.ts';
import { spokenForm } from './spoken.ts';

export interface BlockNotes {
  of: string;
  english?: readonly number[];
  say?: Readonly<Record<string, string>>;
}

export type NarrationNotes = Readonly<Record<string, BlockNotes>>;

export interface NotedBlock {
  spoken: string[];
  english?: readonly number[];
}

export function loadNotes(file: string): NarrationNotes {
  if (!existsSync(file)) return {};
  return JSON.parse(readFileSync(file, 'utf8')) as NarrationNotes;
}

function notesOn(
  { key, text }: BlockText,
  sentences: readonly TextSpan[],
  notes: NarrationNotes,
): BlockNotes | undefined {
  const block = notes[key];
  if (!block) return undefined;
  if (block.of !== digest(text)) {
    throw new Error(`the notes on ${key} were written for another text (${digest(text)} now)`);
  }
  const named = [...Object.keys(block.say ?? {}).map(Number), ...(block.english ?? [])];
  const stray = named.find((index) => sentences[index] === undefined);
  if (stray !== undefined) throw new Error(`the notes on ${key} name a sentence ${stray}`);
  return block;
}

export function notedBlock(
  block: BlockText,
  sentences: readonly TextSpan[],
  language: string,
  notes: NarrationNotes,
): NotedBlock {
  const noted = notesOn(block, sentences, notes);
  const spoken = sentences.map(
    (sentence, index) => noted?.say?.[index] ?? spokenForm(sentence.text, language),
  );
  return { spoken, english: noted?.english };
}
