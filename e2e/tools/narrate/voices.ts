import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const KOKORO_SCRIPT = fileURLToPath(new URL('./kokoro.py', import.meta.url));
const PYTHON = 'NARRATE_PYTHON';
const DEFAULT_PYTHON = 'python3';
const KOKORO_FILES = ['KOKORO_MODEL', 'KOKORO_VOICES'] as const;

export interface KokoroVoice {
  provider: 'kokoro';
  name: string;
  speed: number;
  language: string;
}

export type Voice = KokoroVoice;

export interface Line {
  text: string;
  file: string;
}

export const VOICES: Readonly<Record<string, Voice>> = {
  en: { provider: 'kokoro', name: 'af_heart', speed: 1, language: 'en-us' },
};

export function voiceName(voice: Voice): string {
  return `${voice.provider}-${voice.name}`;
}

function kokoro(lines: readonly Line[], voice: KokoroVoice): Promise<void> {
  const missing = KOKORO_FILES.find((name) => !existsSync(process.env[name] ?? ''));
  if (missing)
    throw new Error(`set ${missing} to the Kokoro file, see e2e/tools/narrate/README.md`);
  return new Promise((resolve, reject) => {
    const child = spawn(process.env[PYTHON] ?? DEFAULT_PYTHON, [KOKORO_SCRIPT], {
      stdio: ['pipe', 'ignore', 'inherit'],
    });
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`kokoro.py ended with code ${code}`)),
    );
    child.stdin.end(
      JSON.stringify({ voice: voice.name, speed: voice.speed, language: voice.language, lines }),
    );
  });
}

export async function synthesize(lines: readonly Line[], voice: Voice): Promise<void> {
  const pending = lines.filter(({ file }) => !existsSync(file));
  if (pending.length > 0) await kokoro(pending, voice);
}
