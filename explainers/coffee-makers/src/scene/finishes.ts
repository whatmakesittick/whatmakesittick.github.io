import { Color, DoubleSide } from 'three';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { MaterialFinish } from '@core/scene/materials';
import { SCHEME_COLORS } from '../theme';
import type { CoffeeColors } from '../theme';

interface Palette {
  aluminium: string;
  steel: string;
  chrome: string;
  inside: string;
  brass: string;
  copper: string;
  bakelite: string;
  plasticDark: string;
  plasticMid: string;
  tank: string;
  rubber: string;
  ceramic: string;
  glass: string;
  hotPlate: string;
  burner: string;
  coil: string;
  paper: string;
  groundsDry: string;
  cabinet: string;
  backsplash: string;
}

const PALETTES: Readonly<Record<Scheme, Palette>> = {
  dark: {
    aluminium: '#b4b8bd',
    steel: '#c2c6cc',
    chrome: '#dfe3e7',
    inside: '#6c7076',
    brass: '#c49a52',
    copper: '#c07a52',
    bakelite: '#1c1a19',
    plasticDark: '#2a2c30',
    plasticMid: '#45484e',
    tank: '#cfe2ea',
    rubber: '#2e2926',
    ceramic: '#f2efe9',
    glass: '#e4eef2',
    hotPlate: '#3c3f44',
    burner: '#2b2d31',
    coil: '#b0672e',
    paper: '#efe6d2',
    groundsDry: '#7a5638',
    cabinet: '#2c2925',
    backsplash: '#2b3035',
  },
  light: {
    aluminium: '#9da2a8',
    steel: '#a8adb4',
    chrome: '#bfc4ca',
    inside: '#5f646b',
    brass: '#a8803c',
    copper: '#a8633c',
    bakelite: '#1e1c1b',
    plasticDark: '#33363b',
    plasticMid: '#53575e',
    tank: '#b9d3df',
    rubber: '#35302c',
    ceramic: '#f6f4ef',
    glass: '#cfdde3',
    hotPlate: '#45484e',
    burner: '#34373c',
    coil: '#9a5626',
    paper: '#e9dfc7',
    groundsDry: '#6e4b2f',
    cabinet: '#c9c0b0',
    backsplash: '#dedad1',
  },
};

const LIQUID_GLOW = 0.1;
const LIQUID_REFLECTION = 0.35;
const GLASS_OPACITY = 0.16;
const TANK_OPACITY = 0.3;
const SHADOW_OPACITY = 0.55;

function solid(color: string, roughness: number, metalness = 0): MaterialFinish {
  return { color, roughness, metalness };
}

function liquid(color: string, roughness: number): MaterialFinish {
  return {
    color,
    roughness,
    metalness: 0,
    envMapIntensity: LIQUID_REFLECTION,
    emissive: new Color(color).multiplyScalar(LIQUID_GLOW),
    side: DoubleSide,
  };
}

function veil(color: string, opacity: number, roughness: number): MaterialFinish {
  return { color, roughness, metalness: 0, transparent: true, opacity, depthWrite: false };
}

function finishesFor(palette: Palette, colors: CoffeeColors) {
  return {
    aluminium: solid(palette.aluminium, 0.42, 0.85),
    steel: solid(palette.steel, 0.3, 0.9),
    chrome: solid(palette.chrome, 0.12, 1),
    inside: solid(palette.inside, 0.55, 0.6),
    brass: solid(palette.brass, 0.32, 0.9),
    copper: solid(palette.copper, 0.35, 0.9),
    bakelite: solid(palette.bakelite, 0.45),
    plasticDark: solid(palette.plasticDark, 0.55),
    plasticMid: solid(palette.plasticMid, 0.5),
    rubber: solid(palette.rubber, 0.85),
    ceramic: solid(palette.ceramic, 0.22),
    paper: solid(palette.paper, 0.9),
    hotPlate: {
      ...solid(palette.hotPlate, 0.38, 0.75),
      emissive: colors.heaterGlow,
      emissiveIntensity: 0,
    },
    burner: solid(palette.burner, 0.5, 0.4),
    heaterRing: {
      ...solid(palette.burner, 0.6, 0.5),
      emissive: colors.heaterGlow,
      emissiveIntensity: 0,
    },
    coil: solid(palette.coil, 0.4, 0.8),
    groundsDry: solid(palette.groundsDry, 0.95),
    glass: veil(palette.glass, GLASS_OPACITY, 0.05),
    tank: veil(palette.tank, TANK_OPACITY, 0.15),
    water: liquid(colors.coldWater, 0.32),
    coffee: liquid(colors.coffee, 0.3),
    crema: liquid(colors.crema, 0.5),
    counter: solid(colors.counter, 0.62),
    cabinet: solid(palette.cabinet, 0.7),
    wall: solid(colors.wall, 0.95),
    backsplash: solid(palette.backsplash, 0.35),
    shadow: { color: '#000000', transparent: true, opacity: SHADOW_OPACITY, depthWrite: false },
  } as const satisfies Record<string, MaterialFinish>;
}

export type FinishName = keyof ReturnType<typeof finishesFor>;

const SCHEME_FINISHES: Readonly<Record<Scheme, Readonly<Record<FinishName, MaterialFinish>>>> = {
  dark: finishesFor(PALETTES.dark, SCHEME_COLORS.dark),
  light: finishesFor(PALETTES.light, SCHEME_COLORS.light),
};

export const FINISHES = SCHEME_FINISHES[activeScheme()];

export const PALETTE = PALETTES[activeScheme()];
