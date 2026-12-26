import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SPEAK_SCRIPT = fileURLToPath(new URL('./speak.py', import.meta.url));
const PYTHON = 'NARRATE_PYTHON';
const DEFAULT_PYTHON = 'python3';

export interface KokoroVoice {
  provider: 'kokoro';
  name: string;
  speed: number;
  language: string;
}

export interface SupertonicVoice {
  provider: 'supertonic';
  name: string;
  speed: number;
  language: string;
  steps: number;
}

export type Voice = KokoroVoice | SupertonicVoice;

export interface Line {
  text: string;
  file: string;
}

export const VOICES: Readonly<Record<string, Voice>> = {
  en: { provider: 'kokoro', name: 'af_heart', speed: 1, language: 'en-us' },
  uk: { provider: 'supertonic', name: 'F1', speed: 1, language: 'uk', steps: 12 },
};

const MODEL_FILES: Readonly<Record<Voice['provider'], readonly string[]>> = {
  kokoro: ['KOKORO_MODEL', 'KOKORO_VOICES'],
  supertonic: [],
};

export function voiceName(voice: Voice): string {
  return `${voice.provider}-${voice.name}`;
}

function speak(lines: readonly Line[], voice: Voice): Promise<void> {
  const missing = MODEL_FILES[voice.provider].find((name) => !existsSync(process.env[name] ?? ''));
  if (missing) throw new Error(`set ${missing} to the model file, see e2e/tools/narrate/README.md`);
  return new Promise((resolve, reject) => {
    const child = spawn(process.env[PYTHON] ?? DEFAULT_PYTHON, [SPEAK_SCRIPT], {
      stdio: ['pipe', 'ignore', 'inherit'],
    });
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`speak.py ended with code ${code}`)),
    );
    child.stdin.end(JSON.stringify({ ...voice, lines }));
  });
}

export async function synthesize(lines: readonly Line[], voice: Voice): Promise<void> {
  const pending = lines.filter(({ file }) => !existsSync(file));
  if (pending.length > 0) await speak(pending, voice);
}
