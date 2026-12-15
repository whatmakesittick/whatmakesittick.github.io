import { MeshPhysicalMaterial, Vector2 } from 'three';
import type { Texture } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { activeScheme } from '@core/theme';
import { THEME } from '../theme';

const PAINT = {
  anodised: '#17181b',
  copper: '#c9824a',
  steel: '#b8bec6',
  controller: '#141517',
  lid: '#2b2e33',
  leadRed: '#b8261d',
  leadBlack: '#18191b',
  foot: '#c6cacf',
  plastic: '#eceef0',
  strap: '#1a1b1e',
  pack: '#30343a',
  label: '#dcd8c8',
  cradle: '#eef0f2',
  tray: '#1e2023',
  blade: '#18191c',
} as const;

const SCHEME = activeScheme();
const RIM_GLOW = { dark: 2.6, light: 1.7 }[SCHEME];
const DISC_TINT = { dark: '#9aa3ad', light: '#33373d' }[SCHEME];
const WEAVE_DEPTH = 0.45;

const REFLECTION = { deck: 1.1, satin: 0.9, metal: 1.25, matte: 0.35 } as const;

export const LOOK = {
  rim: THEME.rim,
  discTint: DISC_TINT,
  ghostTint: PAINT.blade,
  tipRing: THEME.thrust,
} as const;

export interface BoardFinishes {
  deck: MeshPhysicalMaterial;
  rimStrip: MaterialFinish;
  carbon: MaterialFinish;
  blade: MaterialFinish;
  anodised: MaterialFinish;
  copper: MaterialFinish;
  steel: MaterialFinish;
  foot: MaterialFinish;
  controller: MaterialFinish;
  lid: MaterialFinish;
  leadRed: MaterialFinish;
  leadBlack: MaterialFinish;
  plastic: MaterialFinish;
  strap: MaterialFinish;
  pack: MaterialFinish;
  label: MaterialFinish;
  cradle: MaterialFinish;
  tray: MaterialFinish;
}

function surface(
  envMap: Texture,
  color: string,
  roughness: number,
  metalness: number,
  envMapIntensity: number,
): MaterialFinish {
  return { color, roughness, metalness, envMap, envMapIntensity };
}

function deckMaterial(envMap: Texture): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color: THEME.deck,
    roughness: 0.45,
    metalness: 0,
    clearcoat: 0.3,
    clearcoatRoughness: 0.35,
    envMap,
    envMapIntensity: REFLECTION.deck,
  });
}

export function boardFinishes(envMap: Texture, weave: Texture): BoardFinishes {
  const woven = (color: string, roughness: number): MaterialFinish => ({
    ...surface(envMap, color, roughness, 0.15, REFLECTION.satin),
    normalMap: weave,
    normalScale: new Vector2(WEAVE_DEPTH, WEAVE_DEPTH),
  });
  return {
    deck: deckMaterial(envMap),
    rimStrip: {
      color: THEME.rim,
      emissive: THEME.rim,
      emissiveIntensity: RIM_GLOW,
      roughness: 0.3,
      metalness: 0,
    },
    carbon: woven(THEME.carbon, 0.35),
    blade: woven(PAINT.blade, 0.32),
    anodised: surface(envMap, PAINT.anodised, 0.32, 0.8, REFLECTION.metal),
    copper: surface(envMap, PAINT.copper, 0.28, 1, REFLECTION.metal),
    steel: surface(envMap, PAINT.steel, 0.22, 1, REFLECTION.metal),
    foot: surface(envMap, PAINT.foot, 0.8, 0, REFLECTION.matte),
    controller: surface(envMap, PAINT.controller, 0.45, 0.6, REFLECTION.metal),
    lid: surface(envMap, PAINT.lid, 0.6, 0.2, REFLECTION.matte),
    leadRed: surface(envMap, PAINT.leadRed, 0.45, 0, REFLECTION.satin),
    leadBlack: surface(envMap, PAINT.leadBlack, 0.5, 0, REFLECTION.satin),
    plastic: surface(envMap, PAINT.plastic, 0.5, 0, REFLECTION.satin),
    strap: surface(envMap, PAINT.strap, 0.75, 0, REFLECTION.matte),
    pack: surface(envMap, PAINT.pack, 0.3, 0.25, REFLECTION.satin),
    label: surface(envMap, PAINT.label, 0.65, 0, REFLECTION.matte),
    cradle: surface(envMap, PAINT.cradle, 0.5, 0, REFLECTION.satin),
    tray: surface(envMap, PAINT.tray, 0.6, 0.3, REFLECTION.matte),
  };
}
