export type LonLat = readonly [lonE: number, latN: number];

export interface EarthData {
  readonly coast: string;
  readonly cities: string;
}

export interface City {
  readonly at: LonLat;
  readonly size: number;
}

const COAST_STEP_DEG = 0.04;
const CITY_STEP_DEG = 0.1;
const LARGEST_SIZE_STEP = 15;
const WEST_EDGE_DEG = -180;
const SOUTH_EDGE_DEG = -90;
const VARINT_BITS = 7;
const VARINT_LOW = 0x7f;
const VARINT_MORE = 0x80;

class PackedBytes {
  private readonly bytes: Uint8Array;
  private place = 0;

  constructor(base64: string) {
    this.bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
  }

  get hasMore(): boolean {
    return this.place < this.bytes.length;
  }

  byte(): number {
    this.place += 1;
    return this.bytes[this.place - 1];
  }

  signed(): number {
    let value = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = this.byte();
      value |= (byte & VARINT_LOW) << shift;
      shift += VARINT_BITS;
    } while (byte & VARINT_MORE);
    return (value >>> 1) ^ -(value & 1);
  }
}

export function readCoast(base64: string): LonLat[][] {
  const packed = new PackedBytes(base64);
  const rings: LonLat[][] = [];
  while (packed.hasMore) {
    let [x, y] = [0, 0];
    rings.push(
      Array.from({ length: packed.signed() }, (): LonLat => {
        x += packed.signed();
        y += packed.signed();
        return [x * COAST_STEP_DEG, y * COAST_STEP_DEG];
      }),
    );
  }
  return rings;
}

export function readCities(base64: string): City[] {
  const packed = new PackedBytes(base64);
  const cities: City[] = [];
  let [x, y] = [0, 0];
  while (packed.hasMore) {
    x += packed.signed();
    y += packed.signed();
    cities.push({
      at: [WEST_EDGE_DEG + x * CITY_STEP_DEG, SOUTH_EDGE_DEG + y * CITY_STEP_DEG],
      size: packed.byte() / LARGEST_SIZE_STEP,
    });
  }
  return cities;
}
