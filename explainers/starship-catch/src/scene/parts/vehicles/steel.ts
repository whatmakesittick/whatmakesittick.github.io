import {
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
} from 'three';
import type { MeshStandardMaterialParameters, Texture } from 'three';
import { FULL_TURN, clamp } from '@core/math';
import { registered } from '@core/scene/meshes';
import { THEME } from '../../../theme';
import type { MaterialGroup, PartContext } from '../context';
import { FLAME_GAIN, flameLit } from '../flameLight';
import { hash } from './shapes';

export type HeatAt = (azimuth: number, y: number) => number;

export interface SteelMaps {
  rough: Texture;
  normal: Texture;
}

export const RING_M = 1.8;
const CHANNELS = 4;
const BYTE = 255;
const ANISOTROPY = 4;
const GRAIN_PRIME = 2654435761;
const UINT_RANGE = 2 ** 32;
const DETAIL = {
  size: 256,
  rings: 4,
  around: 4,
  weld: 1.6,
  weldDepth: 0.6,
  seamDepth: 0.12,
  seamRough: 0.3,
  streak: 0.3,
  zone: 3,
} as const;
const ROUGH = { base: 0.34, ring: 0.03, streak: 0.14, grain: 0.04, weld: 0.16 } as const;
const TONE = {
  width: 128,
  height: 512,
  ring: 0.05,
  warm: 0.03,
  weld: 0.09,
  weldM: 0.09,
  streak: 0.1,
  run: 7,
  soot: 0.5,
  blur: 4,
} as const;
const SOOT: readonly [number, number, number] = [0.16, 0.13, 0.11];
const HEAT: readonly (readonly [number, number, number])[] = [
  [1, 1, 1],
  [0.93, 0.84, 0.62],
  [0.8, 0.6, 0.36],
  [0.56, 0.38, 0.5],
  [0.3, 0.42, 0.64],
];
const STEEL = {
  metalness: 0.82,
  reflection: 1.1,
  normal: 0.6,
} as const;
export const MACHINED: MeshStandardMaterialParameters = {
  color: '#d9dcdf',
  metalness: 0.9,
  roughness: 0.26,
  envMapIntensity: 1.45,
};
export const PAD: MeshStandardMaterialParameters = {
  color: '#08090a',
  metalness: 0,
  roughness: 0.92,
  envMapIntensity: 0.2,
};

function dataTexture(
  pixels: Uint8Array,
  size: readonly [number, number],
  repeat: readonly [number, number],
  wrapT: Texture['wrapT'] = RepeatWrapping,
): DataTexture {
  const texture = new DataTexture(pixels, ...size);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = wrapT;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = ANISOTROPY;
  texture.repeat.set(...repeat);
  texture.needsUpdate = true;
  return texture;
}

function ridge(offset: number, width: number): number {
  return Math.exp(-(offset * offset) / (width * width));
}

function ridgeSlope(offset: number, width: number): number {
  return ((-2 * offset) / (width * width)) * ridge(offset, width);
}

function writeNormal(pixels: Uint8Array, index: number, x: number, y: number): void {
  const length = Math.hypot(x, y, 1);
  pixels[index] = ((x / length + 1) * BYTE) / 2;
  pixels[index + 1] = ((y / length + 1) * BYTE) / 2;
  pixels[index + 2] = ((1 / length + 1) * BYTE) / 2;
  pixels[index + 3] = BYTE;
}

function streaks(size: number): number[] {
  const raw = Array.from({ length: size }, (_, column) => hash(column) - 1 / 2);
  return raw.map(
    (value, column) => (value + raw[(column + 1) % size] + raw[(column + size - 1) % size]) / 3,
  );
}

function grain(index: number): number {
  return (Math.imul(index, GRAIN_PRIME) >>> 0) / UINT_RANGE - 1 / 2;
}

export function detailPixels(size: number = DETAIL.size): readonly [Uint8Array, Uint8Array] {
  const ringPixels = size / DETAIL.rings;
  const rough = new Uint8Array(size * size * CHANNELS);
  const normal = new Uint8Array(size * size * CHANNELS);
  const streak = streaks(size);
  const offsets = Array.from({ length: size }, (_, column) => column - size / 2);
  const seamSlope = offsets.map((offset) => -ridgeSlope(offset, DETAIL.weld) * DETAIL.seamDepth);
  const seamHeat = offsets.map((offset) => ridge(offset, DETAIL.zone));
  for (let row = 0; row < size; row += 1) {
    const ring = Math.floor(row / ringPixels);
    const along = (row + 1 / 2) / ringPixels;
    const weld = (along - Math.round(along)) * ringPixels;
    const weldSlope = -ridgeSlope(weld, DETAIL.weld) * DETAIL.weldDepth;
    const weldHeat = ridge(weld, DETAIL.zone);
    const seam = Math.floor(hash(ring + DETAIL.rings) * size);
    const ringRough = ROUGH.base + (hash(ring + 2 * DETAIL.rings) - 1 / 2) * ROUGH.ring;
    for (let column = 0; column < size; column += 1) {
      const index = (row * size + column) * CHANNELS;
      const across = (column - seam + (3 * size) / 2) % size;
      const slope = streak[(column + 1) % size] - streak[column];
      writeNormal(normal, index, seamSlope[across] + slope * DETAIL.streak, weldSlope);
      const level =
        ringRough +
        streak[column] * ROUGH.streak +
        grain(index) * ROUGH.grain +
        Math.max(weldHeat, seamHeat[across] * DETAIL.seamRough) * ROUGH.weld;
      rough.fill(clamp(level, 0, 1) * BYTE, index, index + CHANNELS);
    }
  }
  return [rough, normal];
}

export function heatTint(level: number): readonly [number, number, number] {
  const at = clamp(level, 0, 1) * (HEAT.length - 1);
  const low = Math.min(Math.floor(at), HEAT.length - 2);
  const share = at - low;
  const mix = (channel: number) =>
    HEAT[low][channel] * (1 - share) + HEAT[low + 1][channel] * share;
  return [mix(0), mix(1), mix(2)];
}

const noSoot: HeatAt = () => 0;

function sooted(tint: readonly [number, number, number], level: number) {
  const share = clamp(level, 0, 1);
  return tint.map((channel, index) => channel * (1 - share) + SOOT[index] * share);
}

function streakAt(fine: readonly number[], broad: readonly number[], column: number, y: number) {
  const run = Math.floor(y / TONE.run);
  const share = y / TONE.run - run;
  const fade = (value: number) => hash(value * TONE.width + column);
  const length = fade(run) * (1 - share) + fade(run + 1) * share;
  return ((fine[column] + broad[column]) / 2) * length;
}

function weldAt(y: number): number {
  const off = y - Math.round(y / RING_M) * RING_M;
  return ridge(off, TONE.weldM);
}

function normalised(values: readonly number[]): number[] {
  const peak = Math.max(...values.map(Math.abs));
  return values.map((value) => value / peak);
}

function broadStreaks(fine: readonly number[]): number[] {
  const size = fine.length;
  const span = Array.from({ length: 2 * TONE.blur + 1 }, (_, step) => step - TONE.blur);
  return normalised(
    fine.map((_, column) =>
      span.reduce((sum, step) => sum + fine[(column + step + size) % size], 0),
    ),
  );
}

export function tonePixels(
  height: number,
  heat: HeatAt,
  seed: number,
  soot: HeatAt = noSoot,
): Uint8Array {
  const pixels = new Uint8Array(TONE.width * TONE.height * CHANNELS);
  const fine = normalised(streaks(TONE.width));
  const broad = broadStreaks(fine);
  for (let row = 0; row < TONE.height; row += 1) {
    const y = ((row + 1 / 2) / TONE.height) * height;
    const ring = Math.floor(y / RING_M) + seed;
    const weld = 1 - TONE.weld * weldAt(y);
    const tone = (1 - TONE.ring * hash(ring)) * weld;
    const warm = (hash(ring + seed) - 1 / 2) * TONE.warm;
    for (let column = 0; column < TONE.width; column += 1) {
      const azimuth = ((column + 1 / 2) / TONE.width) * FULL_TURN;
      const streak = streakAt(fine, broad, column, y);
      const grime = soot(azimuth, y) * (1 + TONE.soot * streak);
      const [red, green, blue] = sooted(heatTint(heat(azimuth, y)), grime);
      const shade = tone * (1 - TONE.streak * streak);
      const index = (row * TONE.width + column) * CHANNELS;
      pixels[index] = clamp(red * (shade + warm), 0, 1) * BYTE;
      pixels[index + 1] = clamp(green * shade, 0, 1) * BYTE;
      pixels[index + 2] = clamp(blue * (shade - warm), 0, 1) * BYTE;
      pixels[index + 3] = BYTE;
    }
  }
  return pixels;
}

export function steelMaps(context: PartContext): SteelMaps {
  const [rough, normal] = detailPixels();
  const repeat = [DETAIL.around, 1 / (DETAIL.rings * RING_M)] as const;
  return {
    rough: context.tracker.track(dataTexture(rough, [DETAIL.size, DETAIL.size], repeat)),
    normal: context.tracker.track(dataTexture(normal, [DETAIL.size, DETAIL.size], repeat)),
  };
}

export function toneMap(
  context: PartContext,
  height: number,
  heat: HeatAt,
  seed: number,
  soot?: HeatAt,
) {
  const pixels = tonePixels(height, heat, seed, soot);
  const size = [TONE.width, TONE.height] as const;
  const texture = dataTexture(pixels, size, [1, 1 / height], ClampToEdgeWrapping);
  texture.colorSpace = SRGBColorSpace;
  return context.tracker.track(texture);
}

export function steel(
  context: PartContext,
  group: MaterialGroup,
  maps: SteelMaps,
  tone: Texture | null,
): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({
    color: THEME.steel,
    map: tone,
    metalness: STEEL.metalness,
    roughness: 1,
    roughnessMap: maps.rough,
    normalMap: maps.normal,
    normalScale: new Vector2(STEEL.normal, STEEL.normal),
    envMap: context.environment,
    envMapIntensity: STEEL.reflection,
  });
  return registered(context, group, flameLit(material, FLAME_GAIN.steel));
}

export function finish(
  context: PartContext,
  group: MaterialGroup,
  parameters: MeshStandardMaterialParameters,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ envMap: context.environment, ...parameters });
  return registered(context, group, flameLit(material, FLAME_GAIN.hardware));
}
