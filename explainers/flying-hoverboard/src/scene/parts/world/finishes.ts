import type { Texture } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { LOOK } from './look';
import type { WorldTextures } from './paint/textures';

export interface SiteFinishes {
  concrete: MaterialFinish;
  stone: MaterialFinish;
  steel: MaterialFinish;
  road: MaterialFinish;
  painted: MaterialFinish;
  metal: MaterialFinish;
  glow: MaterialFinish;
  lamps: MaterialFinish;
  trees: MaterialFinish;
  ridges: MaterialFinish;
}

const ROAD_OFFSET = -2;

export function siteFinishes(textures: WorldTextures, envMap: Texture): SiteFinishes {
  const finishes: SiteFinishes = {
    concrete: {
      color: LOOK.wet.tone,
      map: textures.concrete,
      roughness: LOOK.wet.roughness,
      envMapIntensity: LOOK.wet.sheen,
    },
    stone: {
      color: '#d2cabb',
      map: textures.stone,
      bumpMap: textures.stone,
      bumpScale: 1,
      roughness: 0.7,
      envMapIntensity: 0.35,
    },
    steel: {
      color: '#a3a9ae',
      map: textures.tread,
      bumpMap: textures.tread,
      bumpScale: 1.5,
      metalness: 0.55,
      roughness: 0.5,
    },
    road: {
      color: '#ffffff',
      map: textures.road,
      roughness: 0.93,
      envMapIntensity: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: ROAD_OFFSET,
      polygonOffsetUnits: ROAD_OFFSET,
    },
    painted: { vertexColors: true, roughness: 0.62, metalness: 0.15, envMapIntensity: 0.5 },
    metal: { color: '#3a3e44', metalness: 0.6, roughness: 0.42 },
    glow: {
      color: '#1d2126',
      emissive: LOOK.windows,
      emissiveIntensity: LOOK.windowGlow,
      roughness: 0.22,
      metalness: 0.1,
    },
    lamps: {
      color: '#d8d4cc',
      emissive: '#ffd9a0',
      emissiveIntensity: LOOK.lamps,
      roughness: 0.4,
    },
    trees: { vertexColors: true, roughness: 0.88, envMapIntensity: 0.3 },
    ridges: { vertexColors: true, roughness: 1, envMapIntensity: 0.25 },
  };
  return Object.fromEntries(
    Object.entries(finishes).map(([name, finish]) => [name, { envMap, ...finish }]),
  ) as unknown as SiteFinishes;
}
