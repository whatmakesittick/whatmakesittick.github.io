import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PHRASE_END } from './captions.ts';
import { run, SAMPLE_RATE } from './ffmpeg.ts';
import type { Script, Speech, Voice, Word } from './storyboard.ts';

const SAY_FORMAT = `LEI16@${SAMPLE_RATE}`;
const ELEVENLABS_URL = 'https://api.elevenlabs.io/v1/text-to-speech';
const ELEVENLABS_FORMAT = 'mp3_44100_128';
const ELEVENLABS_KEY = 'ELEVENLABS_API_KEY';
const DEFAULT_SPEED = 1;

interface Take {
  audio: string;
  words: string;
}

interface Alignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

type Synthesizer<V extends Voice = Voice> = (text: string, voice: V, take: Take) => Promise<void>;

async function duration(file: string): Promise<number> {
  const { stdout } = await run('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'csv=p=0',
    file,
  ]);
  const seconds = Number(stdout.trim());
  if (!Number.isFinite(seconds)) throw new Error(`cannot read the length of ${file}`);
  return seconds;
}

export function estimatedWords(text: string, seconds: number): Word[] {
  const parts = text.split(/\s+/).filter(Boolean);
  const weight = (part: string) => part.length + (PHRASE_END.test(part) ? 3 : 1);
  const total = parts.reduce((sum, part) => sum + weight(part), 0);
  let start = 0;
  return parts.map((part) => {
    const end = start + (seconds * weight(part)) / total;
    const word = { text: part, start, end };
    start = end;
    return word;
  });
}

export function alignedWords(alignment: Alignment): Word[] {
  const words: Word[] = [];
  let current: Word | null = null;
  alignment.characters.forEach((character, index) => {
    if (/\s/.test(character)) {
      current = null;
      return;
    }
    const end = alignment.character_end_times_seconds[index];
    if (current) {
      current.text += character;
      current.end = end;
      return;
    }
    current = { text: character, start: alignment.character_start_times_seconds[index], end };
    words.push(current);
  });
  return words;
}

async function writeEstimatedWords(text: string, take: Take): Promise<void> {
  writeFileSync(take.words, JSON.stringify(estimatedWords(text, await duration(take.audio))));
}

const say: Synthesizer<Extract<Voice, { provider: 'say' }>> = async (text, voice, take) => {
  await run('say', [
    '-v',
    voice.name,
    '-r',
    String(voice.rate),
    `--data-format=${SAY_FORMAT}`,
    '-o',
    take.audio,
    text,
  ]);
  await writeEstimatedWords(text, take);
};

const piper: Synthesizer<Extract<Voice, { provider: 'piper' }>> = async (text, voice, take) => {
  await run('piper', [
    '-m',
    voice.model,
    '--length-scale',
    String(1 / voice.speed),
    '-f',
    take.audio,
    '--',
    text,
  ]);
  await writeEstimatedWords(text, take);
};

const elevenlabs: Synthesizer<Extract<Voice, { provider: 'elevenlabs' }>> = async (
  text,
  voice,
  take,
) => {
  const key = process.env[ELEVENLABS_KEY];
  const url = `${ELEVENLABS_URL}/${voice.voiceId}/with-timestamps?output_format=${ELEVENLABS_FORMAT}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { ...(key ? { 'xi-api-key': key } : {}), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      model_id: voice.model,
      ...(voice.speed === DEFAULT_SPEED ? {} : { voice_settings: { speed: voice.speed } }),
      ...(voice.languageCode ? { language_code: voice.languageCode } : {}),
    }),
  });
  if (!response.ok) {
    const hint = key ? '' : ` (${ELEVENLABS_KEY} is not set)`;
    throw new Error(`elevenlabs answered ${response.status}${hint}: ${await response.text()}`);
  }
  const { audio_base64: audio, alignment } = (await response.json()) as {
    audio_base64: string;
    alignment: Alignment;
  };
  writeFileSync(take.audio, Buffer.from(audio, 'base64'));
  writeFileSync(take.words, JSON.stringify(alignedWords(alignment)));
};

const EXTENSIONS: Record<Voice['provider'], string> = {
  say: 'wav',
  piper: 'wav',
  elevenlabs: 'mp3',
};

function synthesize(text: string, voice: Voice, take: Take): Promise<void> {
  if (voice.provider === 'say') return say(text, voice, take);
  if (voice.provider === 'piper') return piper(text, voice, take);
  return elevenlabs(text, voice, take);
}

function spokenWith(voice: Voice): Record<string, unknown> {
  if (voice.provider === 'say') {
    return { provider: voice.provider, name: voice.name, rate: voice.rate };
  }
  if (voice.provider === 'piper') {
    return { provider: voice.provider, model: voice.model, speed: voice.speed };
  }
  return {
    provider: voice.provider,
    voiceId: voice.voiceId,
    model: voice.model,
    speed: voice.speed,
    languageCode: voice.languageCode,
  };
}

export function takeFor(text: string, voice: Voice, cacheDir: string): Take {
  const key = createHash('sha256')
    .update(JSON.stringify({ voice: spokenWith(voice), text }))
    .digest('hex');
  const stem = `${cacheDir}/${key.slice(0, 16)}`;
  return { audio: `${stem}.${EXTENSIONS[voice.provider]}`, words: `${stem}.json` };
}

export async function narrate(script: Script, cacheDir: string): Promise<Map<string, Speech>> {
  mkdirSync(cacheDir, { recursive: true });
  const speech = new Map<string, Speech>();
  for (const shot of script.shots) {
    if (!shot.say) continue;
    const take = takeFor(shot.say, script.voice, cacheDir);
    if (!existsSync(take.audio) || !existsSync(take.words)) {
      await synthesize(shot.say, script.voice, take);
    }
    speech.set(shot.id, {
      file: take.audio,
      seconds: await duration(take.audio),
      words: JSON.parse(readFileSync(take.words, 'utf8')) as Word[],
    });
  }
  return speech;
}
