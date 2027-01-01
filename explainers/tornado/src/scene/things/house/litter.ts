import type { Random } from '@core/random';
import { WIND_IN_HOUSE } from '../../../model';
import { LITTER } from '../planks';
import type { Plank, Stuff } from '../planks';
import { TONES } from './pieces';
import type { Pieces, Tone } from './pieces';

interface Kind {
  readonly share: number;
  readonly from: number;
  readonly to: number;
  readonly stuff: Stuff;
  readonly tones: readonly Tone[];
  readonly size: (random: Random) => readonly [number, number, number];
}

const KINDS: readonly Kind[] = [
  {
    share: 0.16,
    from: 112,
    to: 210,
    stuff: 'shingle',
    tones: ['shingle'],
    size: (random) => [0.3 + 0.5 * random(), 0.012, 0.16],
  },
  {
    share: 0.4,
    from: 158,
    to: 290,
    stuff: 'wood',
    tones: ['pine', 'paleWood', 'paleWood', 'oak'],
    size: (random) => [0.02 + 0.05 * random(), 0.02 + 0.03 * random(), 0.2 + 1.5 * random() ** 2],
  },
  {
    share: 0.16,
    from: 165,
    to: 260,
    stuff: 'wool',
    tones: ['wool', 'yellowWool', 'wool'],
    size: (random) => [0.1 + 0.3 * random(), 0.05 + 0.1 * random(), 0.1 + 0.4 * random()],
  },
  {
    share: 0.1,
    from: 190,
    to: 270,
    stuff: 'plaster',
    tones: ['plaster', 'yellowRoom', 'blueRoom'],
    size: (random) => [0.1 + 0.5 * random(), 0.013, 0.1 + 0.5 * random()],
  },
  {
    share: 0.12,
    from: 170,
    to: 260,
    stuff: 'board',
    tones: ['board'],
    size: (random) => [0.1 + 0.6 * random(), 0.014, 0.1 + 0.6 * random()],
  },
  {
    share: 0.06,
    from: 200,
    to: 280,
    stuff: 'cloth',
    tones: ['quilt', 'sofa', 'white', 'greenRoom'],
    size: (random) => [0.2 + 0.4 * random(), 0.03, 0.2 + 0.5 * random()],
  },
];

const STEPS = 6;
const LONGEST_M = 62;
const TWO_TURNS = 4 * Math.PI;

export function buildLitter(planks: Plank[], pieces: Pieces, count: number, random: Random): void {
  const [windX, windZ] = WIND_IN_HOUSE;
  KINDS.forEach(({ share, from, to, stuff, tones, size }) => {
    const waves = Array.from({ length: STEPS }, (_, step) =>
      pieces.add({ at: [0, 0, 0], failsKmh: from + ((to - from) * step) / (STEPS - 1), turns: 0 }),
    );
    for (let n = 0; n < count * share; n += 1) {
      const wave = Math.floor(random() * STEPS);
      const along = -4 + LONGEST_M * random() ** 1.8;
      const aside = (random() + random() - 1) * (7 + 0.3 * along);
      const shape = size(random);
      planks.push({
        stuff,
        tone: TONES[tones[Math.floor(random() * tones.length)]],
        piece: waves[wave],
        at: [
          windX * along - windZ * aside,
          0.02 + shape[1] / 2 + 0.06 * random(),
          windZ * along + windX * aside,
        ],
        size: shape,
        tilt: [(random() - 0.5) * 0.3, random() * TWO_TURNS, (random() - 0.5) * 0.3],
        loose: LITTER,
      });
    }
  });
}
