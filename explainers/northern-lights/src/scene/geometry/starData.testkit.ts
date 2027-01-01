import { BYTES_PER_STAR } from './starData';
import type { StarData } from './starData';

export type StarRow = readonly [
  rightAscensionDeg: number,
  declinationDeg: number,
  magnitude: number,
  colour: number,
];

export function packStars(rows: readonly StarRow[]): StarData {
  const bytes = new Uint8Array(rows.length * BYTES_PER_STAR);
  const view = new DataView(bytes.buffer);
  rows.forEach(([rightAscension, declination, magnitude, colour], index) => {
    const at = index * BYTES_PER_STAR;
    view.setUint16(at, Math.round((rightAscension / 360) * 65_535), true);
    view.setInt16(at + 2, Math.round((declination / 90) * 32_767), true);
    view.setUint8(at + 4, Math.round((magnitude + 1.5) * 30));
    view.setUint8(at + 5, Math.round((colour + 0.4) * 100));
  });
  return { count: rows.length, stars: btoa(String.fromCharCode(...bytes)) };
}
