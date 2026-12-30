export interface MoonData {
  readonly color: string;
  readonly relief: string;
  readonly lowestKm: number;
  readonly highestKm: number;
}

export interface MoonImages {
  readonly color: ImageBitmap;
  readonly relief: ImageBitmap;
}

export function webpOf(base64: string): Blob {
  const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
  return new Blob([bytes], { type: 'image/webp' });
}

export async function readMoon({ color, relief }: MoonData): Promise<MoonImages> {
  const [colorImage, reliefImage] = await Promise.all([
    createImageBitmap(webpOf(color)),
    createImageBitmap(webpOf(relief), { colorSpaceConversion: 'none' }),
  ]);
  return { color: colorImage, relief: reliefImage };
}
