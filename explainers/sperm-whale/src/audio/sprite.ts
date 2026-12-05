export const SLICE_SECONDS = 0.3;
export const SLICE_COUNT = 4;
export const SLICE_PEAK_S = 0.06;
export const SLICE_ROTATION: readonly number[] = [0, 1, 2, 3, 2, 1];

export const BUZZ_SECONDS = 5.2;
export const BUZZ_FADE_S = 0.25;

const SOUND_DIRECTORY = 'sperm-whale/sound';

export type SoundFile = 'clicks' | 'coda' | 'buzz';

export const SOUND_FILES: Readonly<Record<SoundFile, string>> = {
  clicks: 'clicks.wav',
  coda: 'coda.wav',
  buzz: 'buzz.mp3',
};

export function soundUrl(file: SoundFile, base = import.meta.env.BASE_URL): string {
  return `${base}${SOUND_DIRECTORY}/${SOUND_FILES[file]}`;
}

export function sliceAt(position: number): number {
  const length = SLICE_ROTATION.length;
  return SLICE_ROTATION[((position % length) + length) % length];
}

export function sliceOffsetS(slice: number): number {
  return slice * SLICE_SECONDS;
}
