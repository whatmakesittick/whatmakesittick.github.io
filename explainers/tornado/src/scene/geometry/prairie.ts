import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat } from 'three';
import type { IUniform } from 'three';
import { webpOf } from '@core/moon/moonData';
import { readPackedGrid, sideOfGrid } from '@core/scene/geometry/packedGrid';
import { FLAT, PATCH_IDS } from './land';
import type { HeightGrid, HeightGrids, PatchId } from './land';

export interface PackedPatch {
  readonly lowestM: number;
  readonly stepM: number;
  readonly heights: string;
}

export type PrairieData = Readonly<Record<PatchId, PackedPatch>>;
export type PrairieTones = Readonly<Record<PatchId, string>>;
export type PatchColours = Readonly<Record<PatchId, ImageBitmap>>;

export type LandUniforms = Readonly<
  Record<'uLandNear' | 'uLandAround' | 'uLandOutside', IUniform<DataTexture>>
>;

const UNIFORM_OF = {
  near: 'uLandNear',
  around: 'uLandAround',
  outside: 'uLandOutside',
} as const satisfies Record<PatchId, keyof LandUniforms>;

function heightTexture({ side, heights }: HeightGrid): DataTexture {
  const halves = Uint16Array.from(heights, (height) => DataUtils.toHalfFloat(height));
  const texture = new DataTexture(halves, side, side, RedFormat, HalfFloatType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function landUniforms(): LandUniforms {
  return {
    uLandNear: { value: heightTexture(FLAT.near) },
    uLandAround: { value: heightTexture(FLAT.around) },
    uLandOutside: { value: heightTexture(FLAT.outside) },
  };
}

export function raiseLand(uniforms: LandUniforms, grids: HeightGrids): void {
  PATCH_IDS.forEach((id) => {
    const uniform = uniforms[UNIFORM_OF[id]];
    uniform.value.dispose();
    uniform.value = heightTexture(grids[id]);
  });
}

async function gridOf({ lowestM, stepM, heights }: PackedPatch): Promise<HeightGrid> {
  const steps = await readPackedGrid(heights);
  return {
    side: sideOfGrid(steps.length),
    heights: Float32Array.from(steps, (step) => lowestM + step * stepM),
  };
}

async function importPrairie(): Promise<PrairieData> {
  const { PRAIRIE } = await import('./prairie.data');
  return PRAIRIE;
}

function byPatch<Value>(values: readonly Value[]): Readonly<Record<PatchId, Value>> {
  return Object.fromEntries(PATCH_IDS.map((id, index) => [id, values[index]])) as Record<
    PatchId,
    Value
  >;
}

export async function loadGrids(
  load: () => Promise<PrairieData> = importPrairie,
): Promise<HeightGrids> {
  const data = await load();
  return byPatch(await Promise.all(PATCH_IDS.map((id) => gridOf(data[id]))));
}

export async function loadColours(): Promise<PatchColours> {
  const { PRAIRIE_TONES } = await import('./prairieTones.data');
  const pictures = PATCH_IDS.map((id) =>
    createImageBitmap(webpOf(PRAIRIE_TONES[id]), { colorSpaceConversion: 'none' }),
  );
  return byPatch(await Promise.all(pictures));
}
