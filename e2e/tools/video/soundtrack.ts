import { ffmpeg, SAMPLE_RATE } from './ffmpeg.ts';
import { MILLISECONDS_PER_SECOND } from './storyboard.ts';
import type { Cue } from './storyboard.ts';

const AUDIO_BITRATE = '192k';

export async function addSoundtrack(
  videoFile: string,
  cues: readonly Cue[],
  outFile: string,
): Promise<void> {
  const inputs = cues.flatMap((cue) => ['-i', cue.file]);
  const delayed = cues.map((cue, index) => {
    const delay = Math.round(cue.start * MILLISECONDS_PER_SECOND);
    return `[${index + 1}:a]aresample=${SAMPLE_RATE},adelay=${delay}:all=1[voice${index}]`;
  });
  const mixed = cues.map((_, index) => `[voice${index}]`).join('');
  const graph = [...delayed, `${mixed}amix=inputs=${cues.length}:normalize=0,apad[track]`].join(
    ';',
  );
  await ffmpeg([
    '-i',
    videoFile,
    ...inputs,
    '-filter_complex',
    graph,
    '-map',
    '0:v',
    '-map',
    '[track]',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    AUDIO_BITRATE,
    '-shortest',
    '-movflags',
    '+faststart',
    outFile,
  ]);
}
