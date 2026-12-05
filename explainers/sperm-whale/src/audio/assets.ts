import { soundUrl } from './sprite';
import type { SoundFile } from './sprite';

export type BufferLoader = (
  context: BaseAudioContext,
  file: SoundFile,
) => Promise<AudioBuffer | null>;

export async function loadBuffer(
  context: BaseAudioContext,
  file: SoundFile,
): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(soundUrl(file));
    if (!response.ok) return null;
    return await context.decodeAudioData(await response.arrayBuffer());
  } catch {
    return null;
  }
}
