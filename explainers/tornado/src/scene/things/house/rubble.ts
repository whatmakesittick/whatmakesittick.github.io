import type { Random } from '@core/random';
import { f } from '../../shaders/text';
import { LITTER } from '../planks';
import type { Plank, Stuff } from '../planks';
import { TONES } from './pieces';
import type { Pieces, Tone } from './pieces';

interface Mound {
  readonly at: readonly [x: number, z: number];
  readonly reachM: number;
  readonly highM: number;
  readonly share: number;
}

interface Kind {
  readonly share: number;
  readonly stuff: Stuff;
  readonly tones: readonly Tone[];
  readonly lean: number;
  readonly size: (random: Random) => readonly [number, number, number];
}

const MOUNDS: readonly Mound[] = [
  { at: [8.9, -1.4], reachM: 2.3, highM: 1.35, share: 0.25 },
  { at: [9.8, 3], reachM: 2.1, highM: 0.85, share: 0.16 },
  { at: [5.6, 5.6], reachM: 1.3, highM: 0.5, share: 0.08 },
  { at: [13.6, -3.4], reachM: 3.1, highM: 0.95, share: 0.14 },
  { at: [2.4, -6.6], reachM: 2.6, highM: 1.1, share: 0.08 },
  { at: [-3.6, -5.8], reachM: 2, highM: 0.7, share: 0.05 },
  { at: [-0.9, 2.7], reachM: 1.6, highM: 0.5, share: 0.08 },
  { at: [3.9, 2.4], reachM: 1.5, highM: 0.55, share: 0.08 },
  { at: [-6.2, 2.2], reachM: 1.6, highM: 0.35, share: 0.08 },
];

const WOOD_TONES = ['pine', 'paleWood', 'paleWood', 'grey'] as const;

const KINDS: readonly Kind[] = [
  {
    share: 0.36,
    stuff: 'wood',
    tones: WOOD_TONES,
    lean: 0.5,
    size: (random) => [0.045, 0.09, 0.9 + 2.9 * random() ** 1.6],
  },
  {
    share: 0.13,
    stuff: 'board',
    tones: ['board', 'board', 'grey'],
    lean: 0.55,
    size: (random) => [0.35 + 0.85 * random(), 0.014, 0.6 + 1.5 * random()],
  },
  {
    share: 0.15,
    stuff: 'siding',
    tones: ['siding', 'trim'],
    lean: 0.35,
    size: (random) => [0.15, 0.014, 0.6 + 2.2 * random()],
  },
  {
    share: 0.17,
    stuff: 'plaster',
    tones: ['plaster', 'white', 'yellowRoom', 'blueRoom'],
    lean: 0.5,
    size: (random) => [0.25 + 0.9 * random(), 0.014, 0.25 + 1.1 * random()],
  },
  {
    share: 0.1,
    stuff: 'wool',
    tones: ['wool', 'yellowWool', 'wool'],
    lean: 0.5,
    size: (random) => [0.25 + 0.6 * random(), 0.12 + 0.14 * random(), 0.25 + 0.5 * random()],
  },
  {
    share: 0.06,
    stuff: 'shingle',
    tones: ['shingle'],
    lean: 0.5,
    size: (random) => [0.3 + 0.7 * random(), 0.02, 0.2 + 0.3 * random()],
  },
  {
    share: 0.03,
    stuff: 'cloth',
    tones: ['quilt', 'white', 'sofa', 'greenRoom'],
    lean: 0.4,
    size: (random) => [0.7 + 0.7 * random(), 0.14, 0.9 + 0.9 * random()],
  },
];

const WAVES_KMH = [197, 203, 209, 216, 224] as const;
const TWO_TURNS = 4 * Math.PI;

const bumps = MOUNDS.map(
  ({ at: [x, z], reachM, highM }) =>
    `high = max(high, ${f(highM)} * exp(-dot(q - vec2(${f(x)}, ${f(z)}), q - vec2(${f(x)}, ${f(z)})) / ${f(2 * reachM * reachM)}));`,
).join('\n  ');

export const MOUND_GLSL = /* glsl */ `
float moundAt(vec2 q) {
  float high = 0.;
  ${bumps}
  return high;
}
`;

function bell(random: Random): number {
  return (random() + random() + random() - 1.5) * 2;
}

export function buildRubble(planks: Plank[], pieces: Pieces, count: number, random: Random): void {
  const waves = WAVES_KMH.map((failsKmh) => pieces.add({ at: [0, 0, 0], failsKmh, turns: 0 }));
  KINDS.forEach(({ share, stuff, tones, lean, size }) =>
    MOUNDS.forEach(({ at: [x, z], reachM, share: part }) => {
      for (let n = 0; n < count * share * part; n += 1)
        planks.push({
          stuff,
          tone: TONES[tones[Math.floor(random() * tones.length)]],
          piece: waves[Math.floor(random() * waves.length)],
          at: [x + bell(random) * reachM, 0, z + bell(random) * reachM],
          size: size(random),
          tilt: [(random() - 0.5) * lean, random() * TWO_TURNS, (random() - 0.5) * lean * 1.4],
          loose: LITTER,
        });
    }),
  );
}
