import { FULL_TURN } from '@core/math';
import { seededRandom } from '@core/random';
import { riverCentreZ } from '../../../../model/layout';
import { fieldNoise, tileNoise } from '../noise';
import { wetRocks } from '../scatter';
import { JETTY, PLATFORM, RIVER_MAP, WATER_EDGE } from '../site';
import { band, ramp } from './texel';
import type { Rgba } from './texel';

interface Wave {
  kx: number;
  ky: number;
  amplitude: number;
  phase: number;
}

interface Obstacle {
  x: number;
  o: number;
  radius: number;
  halfX: number;
  halfO: number;
}

const WAVES = { count: 22, seed: 41, minFrequency: 2, frequencySpan: 22, gain: 0.5 } as const;
const FOAM_SEED = 43;
const STREAK = { cellsU: 2, cellsV: 18, seed: 47 } as const;
const BANK = { line: 29.6, width: 0.7, wash: [28.4, 30.2], washLevel: 0.35 } as const;
const BREAKS = { scale: 0.18, seed: 53, floor: 0.45 } as const;
const RING = { offset: 0.25, width: 0.45 } as const;
const TRAIL = { reach: 7, perSize: 5, spread: 0.09, core: 0.75, length: 45 } as const;
const SHEAR = { drift: 0.05, width: 0.5, widen: 0.035, length: 60, level: 0.7 } as const;
const SLICK = { scaleX: 1 / 30, scaleO: 1 / 7, seed: 59 } as const;
const SHALLOW: readonly [number, number] = [21, 30];
const SKIP = 1.5;

const RIPPLE_WAVES: readonly Wave[] = (() => {
  const random = seededRandom(WAVES.seed);
  return Array.from({ length: WAVES.count }, () => {
    const frequency = WAVES.minFrequency + Math.floor(random() * WAVES.frequencySpan);
    const angle = random() * FULL_TURN;
    const kx = Math.round(Math.cos(angle) * frequency);
    const ky = Math.round(Math.sin(angle) * frequency);
    return { kx, ky, amplitude: 1 / Math.max(Math.hypot(kx, ky), 1), phase: random() * FULL_TURN };
  });
})();

const SLOPE_NORM = RIPPLE_WAVES.reduce(
  (sum, wave) => sum + wave.amplitude * Math.hypot(wave.kx, wave.ky),
  0,
);

export function rippleTexel(u: number, v: number): Rgba {
  let dx = 0;
  let dy = 0;
  for (const { kx, ky, amplitude, phase } of RIPPLE_WAVES) {
    const slope = amplitude * Math.cos((kx * u + ky * v) * FULL_TURN + phase);
    dx += slope * kx;
    dy += slope * ky;
  }
  const foam = tileNoise(u, v, 6, 6, 4, FOAM_SEED);
  const cells = 1 - Math.abs(2 * tileNoise(u, v, 12, 12, 2, FOAM_SEED + 5) - 1);
  return [
    0.5 + (WAVES.gain * dx) / SLOPE_NORM,
    0.5 + (WAVES.gain * dy) / SLOPE_NORM,
    Math.min(1, foam * 0.75 + cells * 0.4),
    tileNoise(u, v, STREAK.cellsU, STREAK.cellsV, 3, STREAK.seed),
  ];
}

const OBSTACLES: readonly Obstacle[] = (() => {
  const rocks = wetRocks().map((rock) => ({
    x: rock.x,
    o: rock.z - riverCentreZ(rock.x),
    radius: rock.size,
    halfX: 0,
    halfO: 0,
  }));
  const piles = PLATFORM.piles.x.flatMap((dx) =>
    PLATFORM.piles.z.map((o) => ({
      x: (PLATFORM.x[0] + PLATFORM.x[1]) / 2 + dx,
      o,
      radius: PLATFORM.piles.radius,
      halfX: 0,
      halfO: 0,
    })),
  );
  const walkway = Array.from({ length: PLATFORM.walkway.piles }, (_, index) => {
    const o =
      PLATFORM.walkway.z[0] +
      ((index + 1) * (WATER_EDGE - PLATFORM.walkway.z[0])) / (PLATFORM.walkway.piles + 1);
    return PLATFORM.walkway.x.map((x) => ({
      x,
      o,
      radius: PLATFORM.piles.radius * 0.7,
      halfX: 0,
      halfO: 0,
    }));
  }).flat();
  const head = box(JETTY.head.x, JETTY.head.z);
  const neck = box(JETTY.neck.x, [JETTY.neck.z[0], WATER_EDGE]);
  return [...rocks, ...piles, ...walkway, head, neck];
})();

function box(x: readonly [number, number], o: readonly [number, number]): Obstacle {
  return {
    x: (x[0] + x[1]) / 2,
    o: (o[0] + o[1]) / 2,
    radius: 0,
    halfX: (x[1] - x[0]) / 2,
    halfO: (o[1] - o[0]) / 2,
  };
}

function obstacleFoam(x: number, o: number, obstacle: Obstacle): number {
  const dx = x - obstacle.x;
  const dO = o - obstacle.o;
  const reachX = obstacle.halfX + obstacle.radius;
  const reachO = obstacle.halfO + obstacle.radius;
  if (dx < -reachX - SKIP || dx > reachX + TRAIL.length || Math.abs(dO) > reachO + SKIP * 4)
    return 0;
  const outX = Math.max(Math.abs(dx) - obstacle.halfX, 0);
  const outO = Math.max(Math.abs(dO) - obstacle.halfO, 0);
  const ring = band(Math.hypot(outX, outO) - obstacle.radius, RING.offset, RING.width);
  const behind = dx - reachX;
  if (behind <= 0) return ring;
  const width = reachO * TRAIL.core + behind * TRAIL.spread + RING.width;
  const fade = Math.exp(-behind / (TRAIL.reach + reachO * TRAIL.perSize));
  const edge =
    obstacle.halfO > 0 ? band(Math.abs(dO) - obstacle.halfO, 0, width * 0.5) : band(dO, 0, width);
  return Math.max(ring, edge * fade);
}

function headShear(x: number, o: number): number {
  const behind = x - JETTY.head.x[1];
  if (behind <= 0) return 0;
  const line = JETTY.head.z[0] - behind * SHEAR.drift;
  const width = SHEAR.width + behind * SHEAR.widen;
  return SHEAR.level * band(o, line, width) * Math.exp(-behind / SHEAR.length);
}

export function riverTexel(u: number, v: number): Rgba {
  const x = RIVER_MAP.x[0] + u * (RIVER_MAP.x[1] - RIVER_MAP.x[0]);
  const o = (v * 2 - 1) * RIVER_MAP.halfWidth;
  const across = Math.abs(o);
  const breaks =
    BREAKS.floor +
    (1 - BREAKS.floor) * fieldNoise(x * BREAKS.scale, o * BREAKS.scale * 2, 3, BREAKS.seed);
  const bank =
    band(across, BANK.line, BANK.width) + BANK.washLevel * ramp(across, BANK.wash[0], BANK.wash[1]);
  let foam = bank * breaks;
  for (const obstacle of OBSTACLES) foam = Math.max(foam, obstacleFoam(x, o, obstacle) * breaks);
  foam = Math.max(foam, headShear(x, o) * breaks);
  const slick = fieldNoise(x * SLICK.scaleX, o * SLICK.scaleO, 3, SLICK.seed);
  return [Math.min(foam, 1), slick, ramp(across, ...SHALLOW), 1];
}
