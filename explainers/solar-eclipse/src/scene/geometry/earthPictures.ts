import { webpOf } from '@core/moon/moonData';

export interface EarthPictures {
  readonly whole: string;
  readonly track: string;
  readonly clouds: string;
  readonly trackBox: readonly [west: number, south: number, east: number, north: number];
}

export interface EarthImages {
  readonly whole: ImageBitmap;
  readonly track: ImageBitmap;
  readonly clouds: ImageBitmap;
}

export async function readEarth({ whole, track, clouds }: EarthPictures): Promise<EarthImages> {
  const [wholeImage, trackImage, cloudImage] = await Promise.all([
    createImageBitmap(webpOf(whole)),
    createImageBitmap(webpOf(track)),
    createImageBitmap(webpOf(clouds)),
  ]);
  return { whole: wholeImage, track: trackImage, clouds: cloudImage };
}
