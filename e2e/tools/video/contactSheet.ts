import { ffmpeg } from './ffmpeg.ts';

const SECONDS_PER_TILE = 2;
const COLUMNS = 8;
const TILE_WIDTH = 360;

export async function contactSheet(
  videoFile: string,
  sheetFile: string,
  seconds: number,
): Promise<void> {
  const tiles = Math.max(1, Math.floor(seconds / SECONDS_PER_TILE));
  const rows = Math.ceil(tiles / COLUMNS);
  const filter = `fps=1/${SECONDS_PER_TILE},scale=${TILE_WIDTH}:-1,tile=${COLUMNS}x${rows}`;
  await ffmpeg(['-i', videoFile, '-vf', filter, '-frames:v', '1', sheetFile]);
}
