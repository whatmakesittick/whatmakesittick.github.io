import { smoothstep } from '@core/math';
import type { AssemblyState } from '../ids';
import { rideStageAt } from '../model';
import type { SkyState } from './parts/skyState';

const DUST = { least: 50, perWide: 0.16, most: 320 } as const;
const SINKS_FROM = 0.5;
const BAND = { from: 1200, gone: 1800 } as const;
const FLASHING: ReadonlySet<string> = new Set(['inside', 'storm']);

function dustHighM(wideM: number): number {
  return Math.min(DUST.most, DUST.least + wideM * DUST.perWide);
}

function isFlashing({ view, ride }: AssemblyState): boolean {
  return ride === null ? view === 'inside' : FLASHING.has(rideStageAt(ride));
}

export function skyStateOf(state: AssemblyState, stillness: boolean): SkyState {
  const { view, storm, tornado, air, sun, glass } = state;
  return {
    storm: {
      shearMs: air.shearMs,
      baseM: storm.baseM,
      topM: storm.topM,
      anvilM: storm.anvilM,
      rain: storm.rain,
      veil: tornado.rainWrap,
      wall: 1,
      slot: 1,
      glass,
      flashes: !stillness && isFlashing(state) ? 1 : 0,
      clearing: storm.clearing,
    },
    funnel: {
      reach: tornado.reach,
      footWideM: tornado.footM,
      topWideM: tornado.headM,
      ringWideM: tornado.ringM,
      foot: tornado.foot,
      bend: tornado.bend,
      rope: tornado.rope,
      torn: tornado.torn,
      hollow: tornado.hollow,
      body: tornado.body,
      split: tornado.vortices > 1 ? tornado.split : 0,
      windMs: tornado.windMs,
    },
    dust: { amount: tornado.dust, wideM: tornado.dustM, highM: dustHighM(tornado.dustM) },
    air: {
      warm: air.shown * air.warm,
      cool: air.shown * air.cool,
      ring: view === 'ring' ? 0 : air.shown * (1 - smoothstep(tornado.ringM, BAND.from, BAND.gone)),
      sinking: air.shown * (tornado.sinking > SINKS_FROM ? 1 : 0),
    },
    sun: { azimuthDeg: sun.azimuthDeg, elevationDeg: sun.elevationDeg },
  };
}
