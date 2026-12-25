import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { FULL_TURN, lerp } from '@core/math';
import { seededRandom } from '@core/random';

const SIZE = 128;
const CHANNELS = 4;
const BYTE = 255;
const WAVES = 26;
const SEED = 1997;
const FREQUENCY = { least: 3, most: 22 } as const;
const SPREAD = 0.62;
const SLOPE_GAIN = 2.3;
const HEIGHT_GAIN = 0.32;

interface Ripple {
  readonly across: number;
  readonly along: number;
  readonly amplitude: number;
  readonly offset: number;
}

function ripples(): Ripple[] {
  const random = seededRandom(SEED);
  return Array.from({ length: WAVES }, () => {
    const frequency = lerp(FREQUENCY.least, FREQUENCY.most, random() ** 2);
    const angle = (random() - 0.5) * FULL_TURN * SPREAD;
    return {
      across: Math.round(Math.cos(angle) * frequency),
      along: Math.round(Math.sin(angle) * frequency),
      amplitude: 1 / frequency,
      offset: random() * FULL_TURN,
    };
  });
}

function toByte(value: number): number {
  return Math.round(Math.min(Math.max(value / 2 + 0.5, 0), 1) * BYTE);
}

export function* rippleTexture(): Generator<void, DataTexture, void> {
  const waves = ripples();
  const pixels = new Uint8Array(SIZE * SIZE * CHANNELS);
  for (let row = 0; row < SIZE; row += 1) {
    for (let column = 0; column < SIZE; column += 1) {
      let height = 0;
      let slopeAcross = 0;
      let slopeAlong = 0;
      for (const { across, along, amplitude, offset } of waves) {
        const angle = ((across * column + along * row) / SIZE) * FULL_TURN + offset;
        const slope = Math.cos(angle) * amplitude;
        height += Math.sin(angle) * amplitude;
        slopeAcross += slope * across;
        slopeAlong += slope * along;
      }
      const at = (row * SIZE + column) * CHANNELS;
      pixels[at] = toByte((slopeAcross * SLOPE_GAIN) / WAVES);
      pixels[at + 1] = toByte((slopeAlong * SLOPE_GAIN) / WAVES);
      pixels[at + 2] = toByte(height * HEIGHT_GAIN);
      pixels[at + 3] = BYTE;
    }
    if (row % (SIZE / 4) === 0) yield;
  }
  const texture = new DataTexture(pixels, SIZE, SIZE);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
