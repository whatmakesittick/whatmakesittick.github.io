export interface MoonRimData {
  readonly heights: string;
  readonly steps: number;
  readonly lowestKm: number;
  readonly kmPerStep: number;
}

export function readRimHeights({ heights, lowestKm, kmPerStep }: MoonRimData): Float32Array {
  return Float32Array.from(atob(heights), (letter) => lowestKm + letter.charCodeAt(0) * kmPerStep);
}
