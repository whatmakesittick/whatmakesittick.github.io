import { webpOf } from '@core/moon/moonData';

export interface NightEarthPictures {
  readonly land: string;
  readonly lights: string;
  readonly nearLights: string;
  readonly nearBox: readonly [west: number, south: number, east: number, north: number];
}

export interface NightEarthImages {
  readonly land: ImageBitmap;
  readonly lights: ImageBitmap;
  readonly nearLights: ImageBitmap;
  readonly nearBox: NightEarthPictures['nearBox'];
}

export async function readNightEarth(pictures: NightEarthPictures): Promise<NightEarthImages> {
  const [land, lights, nearLights] = await Promise.all(
    [pictures.land, pictures.lights, pictures.nearLights].map((picture) =>
      createImageBitmap(webpOf(picture)),
    ),
  );
  return { land, lights, nearLights, nearBox: pictures.nearBox };
}
