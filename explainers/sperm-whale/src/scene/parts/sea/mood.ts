import { Color } from 'three';
import { clamp, lerp } from '@core/math';

export interface MoodStop {
  readonly depthM: number;
  readonly up: string;
  readonly side: string;
  readonly down: string;
  readonly sun: string;
  readonly ambient: number;
  readonly visibilityM: number;
  readonly topLight: string;
  readonly topGain: number;
  readonly caustics: number;
  readonly shafts: number;
  readonly surface: number;
  readonly snow: number;
  readonly lamp: number;
  readonly sparks: number;
  readonly vignette: number;
}

export const MOOD_STOPS: readonly MoodStop[] = [
  {
    depthM: 0,
    up: '#bfe6ff',
    side: '#2a86c0',
    down: '#0d4f86',
    sun: '#fff6e2',
    ambient: 1,
    visibilityM: 95,
    topLight: '#dcebf5',
    topGain: 0.5,
    caustics: 1,
    shafts: 1,
    surface: 1,
    snow: 0.35,
    lamp: 0,
    sparks: 0,
    vignette: 0,
  },
  {
    depthM: 12,
    up: '#7cc6ef',
    side: '#1667a3',
    down: '#073a6a',
    sun: '#e9f6ff',
    ambient: 0.8,
    visibilityM: 90,
    topLight: '#bcd6ec',
    topGain: 1.1,
    caustics: 0.75,
    shafts: 1,
    surface: 0.85,
    snow: 0.4,
    lamp: 0,
    sparks: 0,
    vignette: 0,
  },
  {
    depthM: 40,
    up: '#2f86c4',
    side: '#0c4c84',
    down: '#03264a',
    sun: '#cfe8ff',
    ambient: 0.55,
    visibilityM: 90,
    topLight: '#adc9e6',
    topGain: 2.0,
    caustics: 0.2,
    shafts: 0.65,
    surface: 0.35,
    snow: 0.45,
    lamp: 0,
    sparks: 0,
    vignette: 0.05,
  },
  {
    depthM: 120,
    up: '#16609e',
    side: '#08376a',
    down: '#021a36',
    sun: '#a9d2ff',
    ambient: 0.32,
    visibilityM: 110,
    topLight: '#9fbde4',
    topGain: 2.4,
    caustics: 0,
    shafts: 0,
    surface: 0,
    snow: 0.5,
    lamp: 0.15,
    sparks: 0,
    vignette: 0.15,
  },
  {
    depthM: 220,
    up: '#155090',
    side: '#03203f',
    down: '#000812',
    sun: '#8fc3ff',
    ambient: 0.24,
    visibilityM: 120,
    topLight: '#93b3e2',
    topGain: 2.2,
    caustics: 0,
    shafts: 0,
    surface: 0,
    snow: 0.55,
    lamp: 0.1,
    sparks: 0.1,
    vignette: 0.25,
  },
  {
    depthM: 500,
    up: '#183f72',
    side: '#061833',
    down: '#020914',
    sun: '#6aa6ff',
    ambient: 0.09,
    visibilityM: 120,
    topLight: '#86a8de',
    topGain: 2.1,
    caustics: 0,
    shafts: 0,
    surface: 0,
    snow: 0.7,
    lamp: 0.75,
    sparks: 0.5,
    vignette: 0.32,
  },
  {
    depthM: 850,
    up: '#0f2c55',
    side: '#06152c',
    down: '#020812',
    sun: '#4f8fff',
    ambient: 0.04,
    visibilityM: 120,
    topLight: '#6a8bcc',
    topGain: 1.0,
    caustics: 0,
    shafts: 0,
    surface: 0,
    snow: 0.85,
    lamp: 1.2,
    sparks: 1,
    vignette: 0.38,
  },
];

export interface SeaMood {
  readonly up: Color;
  readonly side: Color;
  readonly down: Color;
  readonly sun: Color;
  readonly top: Color;
  ambient: number;
  extinctionPerM: number;
  caustics: number;
  shafts: number;
  surface: number;
  snow: number;
  lamp: number;
  sparks: number;
  vignette: number;
}

const NUMERIC_KEYS = [
  'ambient',
  'caustics',
  'shafts',
  'surface',
  'snow',
  'lamp',
  'sparks',
  'vignette',
] as const;
const EXTINCTION_AT_VISIBILITY = 2;

export function createMood(): SeaMood {
  return {
    up: new Color(),
    side: new Color(),
    down: new Color(),
    sun: new Color(),
    top: new Color(),
    ambient: 0,
    extinctionPerM: 0,
    caustics: 0,
    shafts: 0,
    surface: 0,
    snow: 0,
    lamp: 0,
    sparks: 0,
    vignette: 0,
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

export function moodAt(depthM: number, out: SeaMood = createMood()): SeaMood {
  const [from, to, share] = bracket(depthM);
  mixColor(out.up, from.up, to.up, share);
  mixColor(out.side, from.side, to.side, share);
  mixColor(out.down, from.down, to.down, share);
  mixColor(out.sun, from.sun, to.sun, share);
  mixColor(out.top, from.topLight, to.topLight, share).multiplyScalar(
    lerp(from.topGain, to.topGain, share),
  );
  NUMERIC_KEYS.forEach((key) => {
    out[key] = lerp(from[key], to[key], share);
  });
  out.extinctionPerM = EXTINCTION_AT_VISIBILITY / lerp(from.visibilityM, to.visibilityM, share);
  return out;
}
