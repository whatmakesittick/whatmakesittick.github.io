export interface Layout {
  width: number;
  height: number;
  blank: readonly [number, number, number, number];
  linear?: boolean;
  clamp?: boolean;
}

export const TERRAIN_TILE_M = 24;
export const STONE_TILE_M = 1.2;
export const TREAD_TILE_M = 0.5;
export const ROAD_TILE = { across: 6, along: 24 } as const;

const CHANNELS = 4;
const BYTE = 255;
const MID = 128;
const TERRAIN_SIZE = 512;

export const LAYOUTS = {
  terrain: { width: TERRAIN_SIZE, height: TERRAIN_SIZE, blank: [MID, MID, MID, MID], linear: true },
  ripples: { width: 256, height: 256, blank: [MID, MID, 0, MID], linear: true },
  river: { width: 1024, height: 128, blank: [0, MID, 0, BYTE], linear: true, clamp: true },
  concrete: { width: 512, height: 512, blank: [150, 148, 142, BYTE], clamp: true },
  stone: { width: 256, height: 256, blank: [MID, MID, MID, BYTE] },
  tread: { width: 128, height: 128, blank: [140, 140, 140, BYTE] },
  road: { width: 128, height: 512, blank: [62, 62, 62, BYTE] },
} as const satisfies Record<string, Layout>;

export type TextureId = keyof typeof LAYOUTS;

export const TEXTURE_IDS = Object.keys(LAYOUTS) as TextureId[];

export function pixelCount(id: TextureId): number {
  const { width, height } = LAYOUTS[id];
  return width * height * CHANNELS;
}
