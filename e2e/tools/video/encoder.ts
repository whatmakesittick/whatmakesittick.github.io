import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { QUIET } from './ffmpeg.ts';

interface EncoderOptions {
  outFile: string;
  fps: number;
  width: number;
  height: number;
  quality: number;
  preset: string;
}

interface Encoder {
  write(frame: Buffer): Promise<void>;
  finish(): Promise<void>;
  abort(): Promise<void>;
}

export function startEncoder(options: EncoderOptions): Encoder {
  const { outFile, fps, width, height, quality, preset } = options;
  const ffmpeg = spawn(
    'ffmpeg',
    [
      ...QUIET,
      '-f',
      'image2pipe',
      '-framerate',
      String(fps),
      '-i',
      '-',
      '-vf',
      `scale=${width}:${height}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
      '-c:v',
      'libx264',
      '-preset',
      preset,
      '-crf',
      String(quality),
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-movflags',
      '+faststart',
      outFile,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const closed = once(ffmpeg, 'close') as Promise<[number | null]>;

  return {
    async write(frame) {
      if (!ffmpeg.stdin.write(frame)) await once(ffmpeg.stdin, 'drain');
    },
    async finish() {
      ffmpeg.stdin.end();
      const [code] = await closed;
      if (code !== 0) throw new Error(`ffmpeg exited with ${code}`);
    },
    async abort() {
      ffmpeg.stdin.destroy();
      ffmpeg.kill('SIGKILL');
      await closed;
    },
  };
}
