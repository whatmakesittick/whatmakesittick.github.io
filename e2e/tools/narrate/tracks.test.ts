import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LANGUAGE } from '../../../src/core/i18n/languages.ts';
import { labelTime, sentenceNamed } from '../../../src/core/narration/cues.ts';
import type { NarrationCue, NarrationScript } from '../../../src/core/narration/script.ts';
import { TRACK_FOLDER, digest } from '../../../src/core/narration/track.ts';
import type { NarratedBlock, NarrationTrack } from '../../../src/core/narration/track.ts';
import { narratedChapters } from './blocks.ts';
import { splitSentences } from './sentences.ts';

const EXPLAINERS = 'explainers';

interface Recording {
  slug: string;
  language: string;
  folder: string;
}

function recordings(): Recording[] {
  return readdirSync(EXPLAINERS).flatMap((slug) => {
    const folder = join(EXPLAINERS, slug, 'public', TRACK_FOLDER);
    if (!existsSync(folder)) return [];
    return readdirSync(folder)
      .filter((name) => name.endsWith('.json'))
      .map((name) => ({ slug, language: name.replace('.json', ''), folder }));
  });
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function lookup(dictionary: unknown, key: string): string {
  const value = key.split('.').reduce<unknown>((node, part) => {
    if (typeof node !== 'object' || node === null) return undefined;
    return (node as Record<string, unknown>)[part];
  }, dictionary);
  return typeof value === 'string' ? value : '';
}

async function cuesOf(slug: string): Promise<readonly NarrationCue[]> {
  if (!existsSync(join(EXPLAINERS, slug, 'src', 'narration.ts'))) return [];
  const module = (await import(`../../../explainers/${slug}/src/narration.ts`)) as {
    NARRATION: NarrationScript;
  };
  return module.NARRATION.cues;
}

function cueProblem(
  cue: NarrationCue,
  block: NarratedBlock | undefined,
  text: string,
  dictionary: unknown,
): string | undefined {
  if (!block) return `${cue.in} is not read aloud`;
  if (cue.sentence !== undefined && !sentenceNamed(block, cue.sentence))
    return `${cue.in} has no sentence ${cue.sentence}`;
  if (cue.at === undefined) return undefined;
  const named = labelTime(cue, text, block, (key) => lookup(dictionary, key));
  return named === undefined ? `${cue.in} does not name ${cue.at}` : undefined;
}

describe('narration recordings', () => {
  it('belong to a language that the explainer ships', () => {
    for (const { slug, language } of recordings())
      expect(existsSync(join(EXPLAINERS, slug, 'locales', `${language}.json`))).toBe(true);
  });
});

describe.each(recordings())('the $language narration of $slug', ({ slug, language, folder }) => {
  const explainer = join(EXPLAINERS, slug);
  const track = readJson(join(folder, `${language}.json`)) as NarrationTrack;
  const dictionary = readJson(join(explainer, 'locales', `${language}.json`));
  const page = readFileSync(join(explainer, 'chapters.html'), 'utf8');
  const chapters = narratedChapters(page, dictionary);

  it('reads every chapter of the page, in order', () => {
    expect(track.chapters.map((chapter) => chapter.id)).toEqual(
      chapters.map((chapter) => chapter.id),
    );
  });

  it('was recorded from the text that is on the page now', () => {
    const recorded = track.chapters.flatMap((chapter) =>
      chapter.blocks.map((block) => `${block.key} ${block.digest}`),
    );
    const written = chapters.flatMap((chapter) =>
      chapter.blocks.map((block) => `${block.key} ${digest(block.text)}`),
    );
    expect(recorded).toEqual(written);
  });

  it('has the audio of every chapter and nothing left over', () => {
    const named = track.chapters.map((chapter) => chapter.audio.split('/')[1]).sort();
    expect(readdirSync(join(folder, language)).sort()).toEqual(named);
  });

  it('times its sentences in order, inside the audio', () => {
    for (const chapter of track.chapters) {
      const times = chapter.blocks.flatMap((block) =>
        block.sentences.flatMap(([, , from, to]) => [from, to]),
      );
      expect(times).toEqual([...times].sort((a, b) => a - b));
      expect(times.at(-1)).toBeLessThanOrEqual(chapter.seconds);
    }
  });

  it('has every sentence and every control that the performance points at', async () => {
    const blocks = new Map(
      track.chapters.flatMap((chapter) => chapter.blocks).map((block) => [block.key, block]),
    );
    const texts = new Map(
      chapters.flatMap((chapter) => chapter.blocks).map((block) => [block.key, block.text]),
    );
    const problems = (await cuesOf(slug)).flatMap(
      (cue) => cueProblem(cue, blocks.get(cue.in), texts.get(cue.in) ?? '', dictionary) ?? [],
    );
    expect(problems).toEqual([]);
  });

  it('says which sentences match the English ones where a cue counts them', async () => {
    const english = new Map(
      narratedChapters(page, readJson(join(explainer, 'locales', `${DEFAULT_LANGUAGE}.json`)))
        .flatMap((chapter) => chapter.blocks)
        .map((block) => [block.key, splitSentences(block.text, DEFAULT_LANGUAGE).length]),
    );
    const counted = new Set(
      (await cuesOf(slug)).filter((cue) => cue.sentence !== undefined).map((cue) => cue.in),
    );
    const problems = track.chapters
      .flatMap((chapter) => chapter.blocks)
      .filter((block) => block.english !== undefined || counted.has(block.key))
      .flatMap((block) => {
        const matched = block.english?.length ?? block.sentences.length;
        const written = english.get(block.key);
        return matched === written ? [] : `${block.key}: ${matched} for ${written} in English`;
      });
    expect(problems).toEqual([]);
  });
});
