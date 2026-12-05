import { Color } from 'three';
import { clamp, lerp } from '@core/math';

export interface MoodStop {
  readonly depthM: number;
  readonly up: string;
  readonly side: string;
  readonly down: string;
  readonly sun: string;
  readonly sunGain: number;
  readonly ambient: number;
  readonly visibilityM: number;
  readonly caustics: number;
  readonly shafts: number;
  readonly surface: number;
  readonly snow: number;
  readonly lamp: number;
  readonly sparks: number;
}

export const MOOD_STOPS: readonly MoodStop[] = [
  {
    depthM: 0,
    up: '#bfe6ff',
    side: '#2a86c0',
    down: '#0d4f86',
    sun: '#fff6e2',
    sunGain: 2.4,
    ambient: 1,
    visibilityM: 95,
    caustics: 1,
    shafts: 1,
    surface: 1,
    snow: 0.35,
    lamp: 0,
    sparks: 0,
  },
  {
    depthM: 12,
    up: '#7cc6ef',
    side: '#1667a3',
    down: '#073a6a',
    sun: '#e9f6ff',
    sunGain: 1.7,
    ambient: 0.8,
    visibilityM: 90,
    caustics: 0.75,
    shafts: 1,
    surface: 0.85,
    snow: 0.4,
    lamp: 0,
    sparks: 0,
  },
  {
    depthM: 40,
    up: '#2f86c4',
    side: '#0c4c84',
    down: '#03264a',
    sun: '#cfe8ff',
    sunGain: 1.1,
    ambient: 0.55,
    visibilityM: 80,
    caustics: 0.2,
    shafts: 0.65,
    surface: 0.35,
    snow: 0.45,
    lamp: 0,
    sparks: 0,
  },
  {
    depthM: 120,
    up: '#0f4f8a',
    side: '#052c56',
    down: '#011329',
    sun: '#a9d2ff',
    sunGain: 0.55,
    ambient: 0.32,
    visibilityM: 70,
    caustics: 0,
    shafts: 0,
    surface: 0,
    snow: 0.5,
    lamp: 0.15,
    sparks: 0,
  },
  {
    depthM: 220,
    up: '#0b3c70',
    side: '#03203f',
    down: '#000812',
    sun: '#8fc3ff',
    sunGain: 0.28,
    ambient: 0.2,
    visibilityM: 60,
    caustics: 0,
    shafts: 0,
    surface: 0,
    snow: 0.55,
    lamp: 0.35,
    sparks: 0.1,
  },
  {
    depthM: 500,
    up: '#021022',
    side: '#010812',
    down: '#000306',
    sun: '#6aa6ff',
    sunGain: 0.08,
    ambient: 0.09,
    visibilityM: 50,
    caustics: 0,
    shafts: 0,
    surface: 0,
    snow: 0.7,
    lamp: 0.75,
    sparks: 0.5,
  },
  {
    depthM: 850,
    up: '#01050b',
    side: '#000307',
    down: '#000103',
    sun: '#4f8fff',
    sunGain: 0,
    ambient: 0.04,
    visibilityM: 45,
    caustics: 0,
    shafts: 0,
    surface: 0,
    snow: 0.85,
    lamp: 1,
    sparks: 1,
  },
];

export interface SeaMood {
  readonly up: Color;
  readonly side: Color;
  readonly down: Color;
  readonly sun: Color;
  ambient: number;
  extinctionPerM: number;
  caustics: number;
  shafts: number;
  surface: number;
  snow: number;
  lamp: number;
  sparks: number;
}

const NUMERIC_KEYS = [
  'ambient',
  'caustics',
  'shafts',
  'surface',
  'snow',
  'lamp',
  'sparks',
] as const;
const EXTINCTION_AT_VISIBILITY = 2;
const NIGHT_KEEPS = { sun: 0, ambient: 0.12, caustics: 0, shafts: 0, surface: 0.1 } as const;

export function createMood(): SeaMood {
  return {
    up: new Color(),
    side: new Color(),
    down: new Color(),
    sun: new Color(),
    ambient: 0,
    extinctionPerM: 0,
    caustics: 0,
    shafts: 0,
    surface: 0,
    snow: 0,
    lamp: 0,
    sparks: 0,
  };
}

function bracket(depthM: number): [MoodStop, MoodStop, number] {
  const depth = Math.max(0, depthM);
  const next = MOOD_STOPS.findIndex((stop) => stop.depthM >= depth);
  if (next <= 0) {
    const edge = next === 0 ? MOOD_STOPS[0] : MOOD_STOPS[MOOD_STOPS.length - 1];
    return [edge, edge, 0];
  }
  const from = MOOD_STOPS[next - 1];
  const to = MOOD_STOPS[next];
  const share = Math.log1p(depth - from.depthM) / Math.log1p(to.depthM - from.depthM);
  return [from, to, clamp(share, 0, 1)];
}

const scratch = new Color();

function mixColor(out: Color, from: string, to: string, share: number): Color {
  return out.set(from).lerp(scratch.set(to), share);
}

export function moodAt(depthM: number, daylight: number, out: SeaMood = createMood()): SeaMood {
  const [from, to, share] = bracket(depthM);
  const day = clamp(daylight, 0, 1);
  mixColor(out.up, from.up, to.up, share);
  mixColor(out.side, from.side, to.side, share);
  mixColor(out.down, from.down, to.down, share);
  mixColor(out.sun, from.sun, to.sun, share).multiplyScalar(
    lerp(from.sunGain, to.sunGain, share) * lerp(NIGHT_KEEPS.sun, 1, day),
  );
  NUMERIC_KEYS.forEach((key) => {
    out[key] = lerp(from[key], to[key], share);
  });
  out.ambient *= lerp(NIGHT_KEEPS.ambient, 1, day);
  out.caustics *= lerp(NIGHT_KEEPS.caustics, 1, day);
  out.shafts *= lerp(NIGHT_KEEPS.shafts, 1, day);
  out.surface *= lerp(NIGHT_KEEPS.surface, 1, day);
  const waterLight = lerp(NIGHT_KEEPS.ambient, 1, day);
  out.up.multiplyScalar(waterLight);
  out.side.multiplyScalar(waterLight);
  out.down.multiplyScalar(waterLight);
  out.extinctionPerM = EXTINCTION_AT_VISIBILITY / lerp(from.visibilityM, to.visibilityM, share);
  return out;
}
