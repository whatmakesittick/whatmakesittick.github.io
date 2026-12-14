import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export const run = promisify(execFile);
export const QUIET = ['-y', '-loglevel', 'error'];
export const SAMPLE_RATE = 48000;

export async function ffmpeg(args: readonly string[]): Promise<void> {
  await run('ffmpeg', [...QUIET, ...args]);
}
