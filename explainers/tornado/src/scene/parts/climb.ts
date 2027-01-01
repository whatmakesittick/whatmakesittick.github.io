import { clamp, lerp, smoothstep } from '@core/math';
import type { Pair, Triple } from '../constants';
import { HEAD, funnelTopM } from './skyState';
import type { SkyState } from './skyState';
import { TOWER, WIND, leanOf } from './stormShape';

export interface Interior {
  readonly ceilingM: number;
  readonly light: number;
  readonly shift: Pair;
}

const { PI, hypot, max, min, sin } = Math;
const CEILING = { overBaseM: 60, perM: 1.8, aheadM: 500, overTopM: 1900 } as const;
const LIGHT = { low: 1.25, middle: 0.42, high: 1.7, atWall: 0.5 } as const;
const DARKENS = { fromM: 400, toM: 3000 } as const;
const BRIGHTENS = 0.5;
const DEEP_IN = 0.55;
const LEAST_RADIUS_M = 20;
const SHAFT = { from: 0.9, reachM: 2500, roomM: 120, overTopM: 1400 } as const;
const INTO_TOWER = { from: 800, to: 5000 } as const;

function lightUnder(ceilingM: number, { storm }: SkyState): number {
  const { fromM, toM } = DARKENS;
  const darker = smoothstep(ceilingM, storm.baseM + fromM, storm.baseM + toM);
  const sunnier = smoothstep(ceilingM, storm.topM * BRIGHTENS, storm.topM);
  return lerp(lerp(LIGHT.low, LIGHT.middle, darker), LIGHT.high, sunnier);
}

function funnelAt({ funnel }: SkyState, share: number): { radiusM: number; axis: Pair } {
  const along = share * share * (1.6 - 0.6 * share);
  const out = sin(PI * share);
  const wide = lerp(funnel.footWideM, funnel.topWideM, 0.55 * share + 0.45 * share ** 2.4);
  return {
    radiusM: max(wide / 2, LEAST_RADIUS_M),
    axis: [
      lerp(funnel.foot[0], HEAD[0], along) + funnel.bend[0] * out,
      lerp(funnel.foot[1], HEAD[1], along) + funnel.bend[1] * out,
    ],
  };
}

function towerAxisAt({ storm }: SkyState, heightM: number): Pair {
  const into = smoothstep(heightM, INTO_TOWER.from, INTO_TOWER.to);
  const drift = leanOf(storm) * max(0, heightM - storm.baseM);
  return [
    lerp(HEAD[0], TOWER.from[0] + WIND[0] * drift, into),
    lerp(HEAD[1], TOWER.from[1] + WIND[1] * drift, into),
  ];
}

export function interiorAt([x, y, z]: Triple, state: SkyState): Interior | null {
  const { baseM, topM } = state.storm;
  const share = clamp(y / funnelTopM(state), 0, 1);
  const open = max(baseM + CEILING.overBaseM, y * CEILING.perM + CEILING.aheadM);
  const ceilingM = min(open, topM + CEILING.overTopM);
  const light = lightUnder(ceilingM, state);
  if (share < SHAFT.from) {
    const { radiusM, axis } = funnelAt(state, share);
    const deep = 1 - hypot(x - axis[0], z - axis[1]) / radiusM;
    if (deep <= 0) return null;
    const entered = smoothstep(deep, 0, DEEP_IN);
    return { ceilingM, light: light * lerp(LIGHT.atWall, 1, entered), shift: [0, 0] };
  }
  const axis = towerAxisAt(state, y);
  const off: Pair = [x - axis[0], z - axis[1]];
  const away = hypot(...off);
  if (y > topM + SHAFT.overTopM || away > SHAFT.reachM) return null;
  const moved = max(0, 1 - SHAFT.roomM / max(away, 1));
  return { ceilingM, light, shift: [off[0] * moved, off[1] * moved] };
}
