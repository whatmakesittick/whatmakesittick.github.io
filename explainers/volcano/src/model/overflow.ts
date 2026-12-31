import { smoothstep } from '@core/math';
import type { VentId, VentReading } from '../ids';
import { MOMENTS } from './clock';
import type { Span } from './clock';
import { fountainM } from './episode';
import { valueAt } from './tables';
import type { Knots } from './tables';

export const DOME_M = 7.5;

export const OVERFLOWS: Readonly<Record<VentId, readonly Span[]>> = {
  north: [
    [-1485, -1484],
    [-1269, -1260],
    [-1194, -1185],
    [-97, -88],
    [-30, 0],
  ],
  south: [
    [-599, -598],
    [-584, -582],
    [-90, -86],
    [-42, 0],
  ],
};

const SHORT_SPILL = 2;
const RISE = { short: 2.5, long: 7 } as const;
const DRAIN = 0.7;
const SPILL_EASE = 0.3;
const DOME_GONE_M = { from: 4, to: 12 } as const;
const FULL_GLOW_M = 12;
const GLOW = { rest: 0.35, spill: 0.7, fountain: 1 } as const;
const OLD_FLAME_GONE = 2;

const EMBER_KNOTS: Knots = [
  [93, GLOW.fountain],
  [98, 0.5],
  [100, GLOW.rest],
];

const FLAME_KNOTS: Knots = [
  [93, 0],
  [94, 1],
  [97, 0.7],
  [100, 0.25],
];

const OLD_FLAME_KNOTS: Knots = [
  [0, 0.25],
  [OLD_FLAME_GONE, 0],
];

function riseOf([from, to]: Span): number {
  return to - from <= SHORT_SPILL ? RISE.short : RISE.long;
}

function levelIn(span: Span, minutes: number): number {
  const [from, to] = span;
  if (minutes <= from) return smoothstep(minutes, from - riseOf(span), from);
  return 1 - smoothstep(minutes, to, to + DRAIN);
}

function spillIn([from, to]: Span, minutes: number): number {
  if (minutes <= from || minutes >= to) return 0;
  return smoothstep(Math.min(minutes - from, to - minutes), 0, SPILL_EASE);
}

function highest(
  vent: VentId,
  minutes: number,
  level: (span: Span, minutes: number) => number,
): number {
  return Math.max(...OVERFLOWS[vent].map((span) => level(span, minutes)));
}

export function flameAt(unit: number): number {
  return unit < OLD_FLAME_GONE ? valueAt(OLD_FLAME_KNOTS, unit) : valueAt(FLAME_KNOTS, unit);
}

export function isSpilling(minutes: number): boolean {
  return highest('north', minutes, spillIn) > 0 || highest('south', minutes, spillIn) > 0;
}

export function ventAt(vent: VentId, unit: number, minutes: number): VentReading {
  const fountain = fountainM(vent, minutes);
  const level = highest(vent, minutes, levelIn);
  const ember = minutes < MOMENTS.collapse ? GLOW.rest : valueAt(EMBER_KNOTS, unit);
  return {
    domeM: DOME_M * level * (1 - smoothstep(fountain, DOME_GONE_M.from, DOME_GONE_M.to)),
    spill: highest(vent, minutes, spillIn),
    glow: Math.max(
      ember,
      GLOW.rest + (GLOW.spill - GLOW.rest) * level,
      GLOW.rest + (GLOW.fountain - GLOW.rest) * smoothstep(fountain, 0, FULL_GLOW_M),
    ),
    flame: flameAt(unit),
  };
}
