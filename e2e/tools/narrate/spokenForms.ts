import { existsSync, readFileSync } from 'node:fs';
import { digest } from '../../../src/core/narration/track.ts';
import type { BlockText } from './blocks.ts';
import type { TextSpan } from './sentences.ts';
import { spokenForm } from './spoken.ts';

export interface SpokenBlockForm {
  of: string;
  say: Readonly<Record<string, string>>;
}

export type SpokenForms = Readonly<Record<string, SpokenBlockForm>>;

export function loadSpokenForms(file: string): SpokenForms {
  if (!existsSync(file)) return {};
  return JSON.parse(readFileSync(file, 'utf8')) as SpokenForms;
}

export function spokenSentences(
  { key, text }: BlockText,
  sentences: readonly TextSpan[],
  language: string,
  forms: SpokenForms,
): string[] {
  const form = forms[key];
  if (form && form.of !== digest(text)) {
    throw new Error(`the spoken form of ${key} was written for another text (${digest(text)} now)`);
  }
  const stray = Object.keys(form?.say ?? {}).find(
    (index) => sentences[Number(index)] === undefined,
  );
  if (stray !== undefined) throw new Error(`the spoken form of ${key} has no sentence ${stray}`);
  return sentences.map(
    (sentence, index) => form?.say[index] ?? spokenForm(sentence.text, language),
  );
}
