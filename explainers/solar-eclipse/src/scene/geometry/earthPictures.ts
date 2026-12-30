import { webpOf } from '@core/moon/moonData';

export interface EarthPictures {
  readonly whole: string;
  readonly track: string;
  readonly trackBox: readonly [west: number, south: number, east: number, north: number];
}

export interface EarthImages {
  readonly whole: ImageBitmap;
  readonly track: ImageBitmap;
}

export async function readEarth({ whole, track }: EarthPictures): Promise<EarthImages> {
  const [wholeImage, trackImage] = await Promise.all([
    createImageBitmap(webpOf(whole)),
    createImageBitmap(webpOf(track)),
  ]);
  return { whole: wholeImage, track: trackImage };
}
