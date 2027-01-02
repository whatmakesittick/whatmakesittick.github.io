import { lerp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import { LOBES } from '../shaders/bakeShader';
import { HEAD, supercellShare } from './skyState';
import type { StormState } from './skyState';

export type Lobe = readonly [x: number, y: number, z: number, radius: number];

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const SEED = 7;
const TURRETS = 34;
const FLANK_TOWERS = 6;
const PER_TOWER = 4;
const SHELF = 1.6;

const SMOOTH = { to: 0.45, from: 0.7 } as const;

const LEAN = { upright: 0.02, perMs: 0.008 } as const;

export const TOWER = { from: [HEAD[0] + 1550, HEAD[1] - 1750], radiusM: 3300 } as const;
export const WIND = [0.955, -0.296] as const;

export function leanOf(storm: StormState): number {
  return lerp(LEAN.upright, LEAN.perMs * storm.shearMs, supercellShare(storm));
}

function turrets(storm: StormState, random: () => number): Lobe[] {
  const { baseM, topM } = storm;
  const lean = leanOf(storm);
  const high = topM - baseM;
  const grown = supercellShare(storm);
  return Array.from({ length: TURRETS }, (_, index) => {
    const share = (index + 0.5) / TURRETS;
    const up = 0.06 + 0.86 * share;
    const turn = index * GOLDEN + random() * 0.7;
    const radius = (900 + 900 * random()) * (0.85 + 0.4 * share);
    const smooth = grown * (1 - smoothstep(up, SMOOTH.to, SMOOTH.from));
    const waist = TOWER.radiusM * (1 - 0.16 * Math.sin(up * Math.PI) + 0.1 * up);
    const out = waist - radius * (0.25 + 0.3 * random() + 0.75 * smooth);
    const y = baseM + up * high;
    const drift = lean * (y - baseM);
    return [
      TOWER.from[0] + WIND[0] * drift + Math.cos(turn) * out,
      y,
      TOWER.from[1] + WIND[1] * drift + Math.sin(turn) * out,
      radius,
    ];
  });
}

function flank(storm: StormState, random: () => number): Lobe[] {
  const { baseM } = storm;
  const grown = supercellShare(storm);
  return Array.from({ length: FLANK_TOWERS * PER_TOWER }, (_, index) => {
    const tower = Math.floor(index / PER_TOWER);
    const step = index % PER_TOWER;
    const away = tower / (FLANK_TOWERS - 1);
    const tall = (6400 * (1 - away) ** 1.25 + 900) * (0.55 + 0.45 * grown);
    const radius =
      grown *
      (1150 - 620 * away) *
      (step === 0 ? SHELF : 1 - 0.14 * step) *
      (0.85 + 0.3 * random());
    const at = 900 + 9800 * away;
    return [
      TOWER.from[0] - 2400 - 0.34 * at + (random() - 0.5) * 900,
      baseM + radius * (step === 0 ? 0.2 : 0.5) + (tall * step) / PER_TOWER,
      TOWER.from[1] + 2900 + 0.94 * at + (random() - 0.5) * 900,
      radius,
    ];
  });
}

function dome(storm: StormState): Lobe[] {
  const { baseM, topM } = storm;
  const drift = leanOf(storm) * (topM - baseM);
  const [x, z] = [TOWER.from[0] + WIND[0] * drift, TOWER.from[1] + WIND[1] * drift];
  const grown = lerp(0.6, 1, supercellShare(storm));
  return [
    [x - 300, topM - 900, z + 200, 2300 * grown],
    [x + 1500, topM - 1300, z - 900, 2000 * grown],
    [x - 1900, topM - 1700, z + 1300, 1900 * grown],
  ];
}

export function stormLobes(storm: StormState): readonly Lobe[] {
  const random = seededRandom(SEED);
  return [...turrets(storm, random), ...flank(storm, random), ...dome(storm)].slice(0, LOBES);
}
