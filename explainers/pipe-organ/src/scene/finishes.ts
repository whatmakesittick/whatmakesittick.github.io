import { DoubleSide } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { THEME } from '../theme';

const WOOD = { roughness: 0.62, metalness: 0, envMapIntensity: 0.7 } as const;
const PIPE = { metalness: 0.88, side: DoubleSide } as const;
const GLASS = { transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.15 } as const;

function lit(color: string, glow: number, base: MaterialFinish = WOOD): MaterialFinish {
  return { ...base, color, emissive: color, emissiveIntensity: glow };
}

export const FINISHES = {
  oak: { ...WOOD, color: THEME.oak },
  oakDark: { ...WOOD, color: THEME.oakDark },
  pine: { ...WOOD, color: THEME.pine },
  pineDouble: { ...WOOD, color: THEME.pine, side: DoubleSide },
  cutWood: lit(THEME.cutFace, 0.22),
  cutSlider: lit(THEME.brass, 0.3, { roughness: 0.45, metalness: 0.2 }),
  cutMetal: lit(THEME.pipeMetal, 0.1, { roughness: 0.5, metalness: 0.5 }),
  glassWood: { ...GLASS, color: THEME.pine },
  glassIron: { ...GLASS, color: THEME.pipeMetal, metalness: 0.5 },
  glassLeather: {
    color: THEME.leather,
    roughness: 0.7,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: DoubleSide,
  },
  facade: { ...PIPE, color: THEME.pipeMetal, roughness: 0.24, envMapIntensity: 2.4 },
  facadeLip: { ...PIPE, color: '#eef1f3', roughness: 0.18, envMapIntensity: 2.6 },
  spotted: { ...PIPE, color: THEME.spottedMetal, roughness: 0.36, envMapIntensity: 1.8 },
  spottedLip: { ...PIPE, color: THEME.pipeMetal, roughness: 0.28, envMapIntensity: 2 },
  reedMetal: { ...PIPE, color: '#c9c2b4', roughness: 0.3, envMapIntensity: 2.2 },
  reedBoot: { ...PIPE, color: '#8f8b84', roughness: 0.45, envMapIntensity: 1.4 },
  playedMetal: lit(THEME.accentKey, 0.07, { ...PIPE, roughness: 0.3, envMapIntensity: 1.8 }),
  liveMetal: lit(THEME.accentKey, 0.2, { ...PIPE, roughness: 0.28, envMapIntensity: 1.8 }),
  playedWood: lit(THEME.accentKey, 0.1),
  liveWood: lit(THEME.accentKey, 0.2),
  mouthDark: { color: '#14110f', roughness: 0.9, metalness: 0, side: DoubleSide },
  brass: { color: THEME.brass, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.8 },
  brassDouble: {
    color: THEME.brass,
    roughness: 0.28,
    metalness: 0.85,
    envMapIntensity: 2,
    side: DoubleSide,
  },
  steel: { color: THEME.pipeMetal, roughness: 0.35, metalness: 0.8, envMapIntensity: 1.4 },
  iron: { color: THEME.iron, roughness: 0.5, metalness: 0.65 },
  ironDouble: { color: THEME.iron, roughness: 0.5, metalness: 0.65, side: DoubleSide },
  leather: { color: THEME.leather, roughness: 0.75, metalness: 0, side: DoubleSide },
  ivory: { color: THEME.ivory, roughness: 0.35, metalness: 0 },
  ebony: { color: THEME.ebony, roughness: 0.3, metalness: 0.05 },
  accent: lit(THEME.accentKey, 0.45, { roughness: 0.4 }),
  accentSoft: lit(THEME.accentKey, 0.18),
  playedIvory: lit(THEME.accentKey, 0.28, { roughness: 0.35 }),
  playedEbony: lit(THEME.accentKey, 0.5, { roughness: 0.35 }),
  duct: { color: '#171310', roughness: 1, metalness: 0 },
  airDuct: {
    color: THEME.air,
    emissive: THEME.air,
    emissiveIntensity: 0.7,
    roughness: 0.4,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  },
} satisfies Record<string, MaterialFinish>;

export type FinishName = keyof typeof FINISHES;
