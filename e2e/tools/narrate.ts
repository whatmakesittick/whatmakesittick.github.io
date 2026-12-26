import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import type { NarratedChapter, NarrationTrack } from '../../src/core/narration/track.ts';
import { TRACK_FOLDER, trackFile } from '../../src/core/narration/track.ts';
import { assembleChapter } from './narrate/assemble.ts';
import { narratedChapters } from './narrate/blocks.ts';
import type { BlockText, ChapterText } from './narrate/blocks.ts';
import { loadNotes, notedBlock } from './narrate/notes.ts';
import type { NarrationNotes } from './narrate/notes.ts';
import { splitSentences } from './narrate/sentences.ts';
import type { TextSpan } from './narrate/sentences.ts';
import { VOICES, synthesize, voiceName } from './narrate/voices.ts';
import type { Line, Voice } from './narrate/voices.ts';
import { readClip, writeClip } from './narrate/wave.ts';
import { ffmpeg } from './video/ffmpeg.ts';

const EXPLAINERS = 'explainers';
const PUBLIC = 'public';
const CACHE = 'NARRATE_CACHE';
const BITRATE = '48k';
const HASH_LENGTH = 8;
const TAKE_LENGTH = 16;
const MILLISECONDS = 1000;

interface SpokenBlock extends BlockText {
  sentences: TextSpan[];
  lines: Line[];
  english?: readonly number[];
}

interface Spoken {
  chapter: ChapterText;
  blocks: SpokenBlock[];
}

function takeFile(cache: string, voice: Voice, text: string): string {
  const key = createHash('sha256').update(JSON.stringify({ voice, text })).digest('hex');
  return join(cache, `${key.slice(0, TAKE_LENGTH)}.wav`);
}

function speak(
  chapter: ChapterText,
  language: string,
  voice: Voice,
  cache: string,
  notes: NarrationNotes,
): Spoken {
  const blocks = chapter.blocks.map(({ key, text }) => {
    const sentences = splitSentences(text, language);
    const { spoken, english } = notedBlock({ key, text }, sentences, language, notes);
    const lines = spoken.map((line) => ({ text: line, file: takeFile(cache, voice, line) }));
    return { key, text, sentences, lines, english };
  });
  return { chapter, blocks };
}

async function encode(wave: string, audio: string): Promise<void> {
  await ffmpeg(['-i', wave, '-c:a', 'aac', '-b:a', BITRATE, '-movflags', '+faststart', audio]);
}

async function record(
  { chapter, blocks }: Spoken,
  language: string,
  folder: string,
  work: string,
): Promise<NarratedChapter> {
  const assembled = assembleChapter(
    blocks.map(({ key, text, sentences, lines, english }) => ({
      key,
      text,
      sentences,
      english,
      clips: lines.map(({ file }) => readClip(file)),
    })),
  );
  const hash = createHash('sha256').update(assembled.clip.samples).digest('hex');
  const name = `${chapter.id}.${hash.slice(0, HASH_LENGTH)}.m4a`;
  const wave = join(work, `${chapter.id}.wav`);
  writeClip(wave, assembled.clip);
  await encode(wave, join(folder, name));
  return {
    id: chapter.id,
    audio: `${language}/${name}`,
    seconds: assembled.seconds,
    blocks: assembled.blocks,
  };
}

function forgetTakes(spoken: readonly Spoken[], keys: readonly string[]): void {
  const named = spoken.flatMap(({ blocks }) => blocks).filter(({ key }) => keys.includes(key));
  for (const { file } of named.flatMap((block) => block.lines)) rmSync(file, { force: true });
}

function removeStale(folder: string, track: NarrationTrack): void {
  const kept = new Set(track.chapters.map(({ audio }) => audio.split('/').at(-1)));
  for (const file of readdirSync(folder)) if (!kept.has(file)) rmSync(join(folder, file));
}

async function main(): Promise<void> {
  const [slug, language, ...again] = process.argv.slice(2);
  const voice = VOICES[language ?? ''];
  if (!slug || !language || !voice) {
    const languages = Object.keys(VOICES).join('|');
    throw new Error(`usage: node e2e/tools/narrate.ts <slug> <${languages}> [block to redo]`);
  }
  const explainer = join(EXPLAINERS, slug);
  const dictionary: unknown = JSON.parse(
    readFileSync(join(explainer, 'locales', `${language}.json`), 'utf8'),
  );
  const chapters = narratedChapters(
    readFileSync(join(explainer, 'chapters.html'), 'utf8'),
    dictionary,
  );
  const cache = process.env[CACHE] ?? join(tmpdir(), 'narrate');
  const work = join(cache, 'work');
  const root = join(explainer, PUBLIC, TRACK_FOLDER);
  const folder = join(root, language);
  for (const directory of [work, folder]) mkdirSync(directory, { recursive: true });

  const notes = loadNotes(join(explainer, TRACK_FOLDER, `${language}.json`));
  const spoken = chapters.map((chapter) => speak(chapter, language, voice, cache, notes));
  forgetTakes(spoken, again);
  const lines = spoken.flatMap(({ blocks }) => blocks.flatMap((block) => block.lines));
  await synthesize(lines, voice);

  const recorded: NarratedChapter[] = [];
  for (const chapter of spoken) recorded.push(await record(chapter, language, folder, work));
  const seconds = recorded.reduce((sum, chapter) => sum + chapter.seconds, 0);
  const track: NarrationTrack = {
    voice: voiceName(voice),
    seconds: Math.round(seconds * MILLISECONDS) / MILLISECONDS,
    chapters: recorded,
  };
  const file = join(explainer, PUBLIC, trackFile(language));
  const options = (await resolveConfig(file)) ?? {};
  writeFileSync(file, await format(JSON.stringify(track), { ...options, filepath: file }));
  removeStale(folder, track);
  console.log(`${slug} ${language}: ${recorded.length} chapters, ${Math.round(seconds)} s`);
}

await main();
