import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat } from 'three';
import type { IUniform } from 'three';
import { webpOf } from '@core/moon/moonData';
import { readPackedGrid, sideOfGrid } from '@core/scene/geometry/packedGrid';
import { FLAT, PATCH_IDS, landOf } from './land';
import type { HeightGrid, HeightGrids, LandAt, PatchId } from './land';

export interface PackedPatch {
  readonly lowestM: number;
  readonly stepM: number;
  readonly heights: string;
  readonly colours: string;
}

export type PrairieData = Readonly<Record<PatchId, PackedPatch>>;
export type PatchColours = Readonly<Record<PatchId, ImageBitmap>>;

export interface Prairie {
  readonly grids: HeightGrids;
  readonly landAt: LandAt;
  readonly colours: PatchColours;
}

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

export async function loadPrairie(
  load: () => Promise<PrairieData> = importPrairie,
): Promise<Prairie> {
  const data = await load();
  const [grids, pictures] = await Promise.all([
    loadGrids(() => Promise.resolve(data)),
    Promise.all(
      PATCH_IDS.map((id) =>
        createImageBitmap(webpOf(data[id].colours), { colorSpaceConversion: 'none' }),
      ),
    ),
  ]);
  return { grids, landAt: landOf(grids), colours: byPatch(pictures) };
}
