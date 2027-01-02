import { lerp, smoothstep } from '@core/math';
import type { TornadoInputs, TornadoReading } from '../ids';
import { MOMENTS, minutesAt } from './clock';
import { GUST_RANGE } from './damage';
import { DAY_SPREAD_C, funnelInAir, headOf, tipOfReach } from './funnel';
import { CALM_MS, measuredAt, motionAt } from './minutes';
import { DAY_BASE_M, formOf } from './storm';
import { DAY_HOLLOW, DAY_SWIRL, swirlShape } from './vortex';
import { DAY_SHEAR_MS } from './wind';

const DUST_OVER_RING = 0.75;
const NEEDS_FORM = { from: 0.5, full: 0.95 } as const;
const LAST_TRACE = 0.1;
const HOUSE_DUST = { calm: 0.45, wild: 1, wideM: 700 } as const;

export const EL_RENO = { widthM: 4200, windMs: 130, baseM: 900 } as const;

const WIDEST: TornadoReading = {
  reach: 1,
  tipM: tipOfReach(EL_RENO.baseM, 1),
  body: 1,
  footM: 1500,
  headM: 2600,
  foot: [-150, 130],
  bend: [40, -20],
  rope: 0,
  torn: 1,
  hollow: 0.85,
  sinking: 1,
  vortices: 4,
  split: 1,
  ringM: 3000,
  windMs: EL_RENO.windMs,
  dust: 1,
  dustM: EL_RENO.widthM,
  rainWrap: 0.5,
};

export function dayTornado(minutes: number): TornadoReading {
  const measured = measuredAt(minutes);
  const motion = motionAt(minutes);
  return {
    ...measured,
    ...motion,
    ...DAY_HOLLOW,
    tipM: tipOfReach(DAY_BASE_M, motion.reach),
    vortices: 1,
    split: 0,
    dustM: measured.ringM * DUST_OVER_RING,
  };
}

export function inOtherWind(tornado: TornadoReading, shearMs: number): TornadoReading {
  if (shearMs === DAY_SHEAR_MS) return tornado;
  const share = smoothstep(formOf(shearMs), NEEDS_FORM.from, NEEDS_FORM.full);
  const reach = tornado.reach * share;
  return {
    ...tornado,
    reach,
    tipM: tipOfReach(DAY_BASE_M, reach),
    body: tornado.body * share,
    dust: tornado.dust * share,
    windMs: lerp(CALM_MS, tornado.windMs, share),
  };
}

export function inOtherAir(tornado: TornadoReading, spreadC: number): TornadoReading {
  if (spreadC === DAY_SPREAD_C) return tornado;
  const { tipM, reach, footM } = funnelInAir(spreadC);
  const shownFootM = Math.max(footM, tornado.footM / 2);
  return { ...tornado, tipM, reach, footM: shownFootM, headM: headOf(tornado.headM, footM) };
}

export function withSwirl(tornado: TornadoReading, swirl: number): TornadoReading {
  if (swirl === DAY_SWIRL) return tornado;
  const { foot, head, ring, hollow, sinking, split, vortices } = swirlShape(swirl);
  return {
    ...tornado,
    footM: tornado.footM * foot,
    headM: tornado.headM * head,
    ringM: tornado.ringM * ring,
    dustM: tornado.dustM * ring,
    hollow,
    sinking,
    split,
    vortices,
  };
}

function nearHouse(tornado: TornadoReading, gustKmh: number): TornadoReading {
  const { calm, wild, wideM } = HOUSE_DUST;
  const share = (gustKmh - GUST_RANGE.min) / (GUST_RANGE.max - GUST_RANGE.min);
  return { ...tornado, dust: lerp(calm, wild, share), dustM: lerp(tornado.dustM, wideM, share) };
}

export function tornadoOf(inputs: TornadoInputs, unit: number): TornadoReading {
  const tornado = dayTornado(minutesAt(unit));
  if (!inputs.held) return tornado;
  switch (inputs.preset) {
    case 'storm':
      return inOtherWind(tornado, inputs.shearMs);
    case 'funnel':
      return inOtherAir(tornado, inputs.spreadC);
    case 'inside':
      if (inputs.stand === 'compare' && inputs.record === 'elReno') return WIDEST;
      return withSwirl(tornado, inputs.swirl);
    case 'house':
      return nearHouse(tornado, inputs.gustKmh);
    default:
      return tornado;
  }
}

export function groundWidthM({ tipM, body, footM }: TornadoReading): number {
  return tipM <= 0 && body > LAST_TRACE ? footM : 0;
}

export const DAY_CONE = dayTornado(MOMENTS.cone);
