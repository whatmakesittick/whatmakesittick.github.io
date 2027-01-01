import { webpOf } from '@core/moon/moonData';

export const PICTURE_IDS = ['turf', 'dirt'] as const;

export type PictureId = (typeof PICTURE_IDS)[number];
export type PictureData = Readonly<Record<PictureId, string>>;
export type Pictures = Readonly<Record<PictureId, ImageBitmap>>;

export async function loadPictures(): Promise<Pictures> {
  const { PICTURES } = await import('./pictures.data');
  const images = await Promise.all(
    PICTURE_IDS.map((id) =>
      createImageBitmap(webpOf(PICTURES[id]), { colorSpaceConversion: 'none' }),
    ),
  );
  return Object.fromEntries(PICTURE_IDS.map((id, index) => [id, images[index]])) as Pictures;
}
