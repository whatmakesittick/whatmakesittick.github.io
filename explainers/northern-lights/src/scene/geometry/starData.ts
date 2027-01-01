export interface StarData {
  readonly count: number;
  readonly stars: string;
}

export interface StarCatalogue {
  readonly count: number;
  readonly rightAscensionDeg: Float32Array;
  readonly declinationDeg: Float32Array;
  readonly magnitude: Float32Array;
  readonly colour: Float32Array;
}

export const BYTES_PER_STAR = 6;

const LARGEST_UINT16 = 65_535;
const LARGEST_INT16 = 32_767;
const FULL_CIRCLE_DEG = 360;
const RIGHT_ANGLE_DEG = 90;
const MAGNITUDE = { perStep: 1 / 30, least: -1.5 } as const;
const COLOUR = { perStep: 1 / 100, least: -0.4 } as const;

export function readStars({ count, stars }: StarData): StarCatalogue {
  const bytes = Uint8Array.from(atob(stars), (letter) => letter.charCodeAt(0));
  if (bytes.length !== count * BYTES_PER_STAR) {
    throw new Error(`Expected ${count} stars, found ${bytes.length / BYTES_PER_STAR}`);
  }
  const view = new DataView(bytes.buffer);
  const read = (value: (start: number) => number) =>
    Float32Array.from({ length: count }, (_, index) => value(index * BYTES_PER_STAR));
  return {
    count,
    rightAscensionDeg: read((at) => (view.getUint16(at, true) * FULL_CIRCLE_DEG) / LARGEST_UINT16),
    declinationDeg: read((at) => (view.getInt16(at + 2, true) * RIGHT_ANGLE_DEG) / LARGEST_INT16),
    magnitude: read((at) => view.getUint8(at + 4) * MAGNITUDE.perStep + MAGNITUDE.least),
    colour: read((at) => view.getUint8(at + 5) * COLOUR.perStep + COLOUR.least),
  };
}
