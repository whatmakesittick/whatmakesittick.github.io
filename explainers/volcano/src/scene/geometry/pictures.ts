import { webpOf } from '@core/moon/moonData';

export const PICTURE_IDS = [
  'day',
  'dusk',
  'layers',
  'layersHeight',
  'blocks',
  'blocksHeight',
  'crust',
  'crustHeight',
  'melt',
] as const;

export type PictureId = (typeof PICTURE_IDS)[number];

export type PictureData = Readonly<Record<PictureId, string>>;

export type Pictures = Readonly<Record<PictureId, ImageBitmap>>;

export type ReadPicture = (webp: Blob) => Promise<ImageBitmap>;

const readPicture: ReadPicture = (webp) =>
  createImageBitmap(webp, { colorSpaceConversion: 'none' });

async function importPictures(): Promise<PictureData> {
  const { PICTURES } = await import('./pictures.data');
  return PICTURES;
}

export async function loadPictures(
  load: () => Promise<PictureData> = importPictures,
  read: ReadPicture = readPicture,
): Promise<Pictures> {
  const data = await load();
  const images = await Promise.all(PICTURE_IDS.map((id) => read(webpOf(data[id]))));
  return Object.fromEntries(PICTURE_IDS.map((id, index) => [id, images[index]])) as Pictures;
}
