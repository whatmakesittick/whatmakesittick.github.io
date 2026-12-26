import { Color, DataTexture, LinearFilter, SRGBColorSpace } from 'three';
import { clamp, lerp } from '@core/math';
import { TEMPERATURE_STOPS } from '../../theme';

const STEPS = 128;
const CHANNELS = 4;
const BYTE = 255;

export const COLDEST_C = TEMPERATURE_STOPS[0][0];
export const WARMEST_C = TEMPERATURE_STOPS[TEMPERATURE_STOPS.length - 1][0];

type Bytes = readonly [red: number, green: number, blue: number];

function bytesOf(color: string): Bytes {
  const hex = new Color(color).getHex(SRGBColorSpace);
  return [(hex >> 16) & BYTE, (hex >> 8) & BYTE, hex & BYTE];
}

export function temperatureBytes(celsius: number): Bytes {
  const held = clamp(celsius, COLDEST_C, WARMEST_C);
  const upper = Math.max(
    TEMPERATURE_STOPS.findIndex(([stop]) => stop >= held),
    1,
  );
  const [fromC, fromColor] = TEMPERATURE_STOPS[upper - 1];
  const [toC, toColor] = TEMPERATURE_STOPS[upper];
  const from = bytesOf(fromColor);
  const to = bytesOf(toColor);
  const share = (held - fromC) / (toC - fromC);
  const mixed = (channel: 0 | 1 | 2) => Math.round(lerp(from[channel], to[channel], share));
  return [mixed(0), mixed(1), mixed(2)];
}

export function paletteTexture(): DataTexture {
  const pixels = new Uint8Array(STEPS * CHANNELS);
  for (let step = 0; step < STEPS; step += 1) {
    const celsius = lerp(COLDEST_C, WARMEST_C, step / (STEPS - 1));
    pixels.set([...temperatureBytes(celsius), BYTE], step * CHANNELS);
  }
  const texture = new DataTexture(pixels, STEPS, 1);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
