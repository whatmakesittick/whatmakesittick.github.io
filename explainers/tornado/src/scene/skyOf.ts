import { lerp, smoothstep } from '@core/math';
import type { AssemblyState, CameraView } from '../ids';
import { RING_RANGE, rideStageAt, touchesGround } from '../model';
import type { FunnelState, SkyState } from './parts/skyState';

const DUST = { least: 50, perWide: 0.16, most: 150, thickM: 700 } as const;
const FLAT = { from: 800, full: 2200, share: 0.8 } as const;
const CURTAIN = { from: 46, full: 52, lifts: 0.5 } as const;
const WIDEST_RAIN = 0.12;
const SINKS_FROM = 0.5;
const SINKS_LEAST_M = 40;
const RING_WALL = { far: 0.7, near: 1.25 } as const;
const BREAKS = { from: 59.12, to: 60.9, goneFrom: 60.1, gone: 61.2 } as const;
const ROPE_LEFT = { footM: 24, headM: 90 } as const;
const BAND = { from: 1200, gone: 1800 } as const;
const WITHOUT_WARM: ReadonlySet<CameraView> = new Set(['funnel', 'beside', 'giant', 'inside']);
const WITHOUT_COOL: ReadonlySet<CameraView> = new Set(['funnel', 'inside']);
const FLASHING: ReadonlySet<string> = new Set(['inside', 'storm']);

function dustHighM(wideM: number): number {
  return Math.min(DUST.most, DUST.least + wideM * DUST.perWide);
}

function curtainOf({ view, minutes, storm }: AssemblyState): number {
  const come = view === 'rope' ? 1 : smoothstep(minutes, CURTAIN.from, CURTAIN.full);
  return come * (1 - smoothstep(storm.clearing, CURTAIN.lifts, 1));
}

function wallOf({ ring, tornado }: AssemblyState): number {
  if (!ring) return 1 - FLAT.share * smoothstep(tornado.headM, FLAT.from, FLAT.full);
  const drawnIn = 1 - smoothstep(ring.radiusM, RING_RANGE.min, RING_RANGE.max);
  return lerp(RING_WALL.far, RING_WALL.near, drawnIn);
}

function bodyOf({ minutes, tornado }: AssemblyState): number {
  if (minutes < BREAKS.from) return tornado.body;
  return 1 - smoothstep(minutes, BREAKS.goneFrom, BREAKS.gone);
}

function widthsOf({
  minutes,
  tornado,
}: AssemblyState): Pick<FunnelState, 'footWideM' | 'topWideM'> {
  const { footM, headM } = tornado;
  if (minutes < BREAKS.from) return { footWideM: footM, topWideM: headM };
  return {
    footWideM: Math.max(footM, ROPE_LEFT.footM),
    topWideM: Math.max(headM, ROPE_LEFT.headM),
  };
}

function sinkingOf({ air, tornado }: AssemblyState): number {
  const isSinking =
    tornado.sinking > SINKS_FROM && touchesGround(tornado) && tornado.footM > SINKS_LEAST_M;
  return isSinking ? air.shown * (1 - tornado.rope) : 0;
}

function isFlashing({ view, ride }: AssemblyState): boolean {
  return ride === null ? view === 'inside' : FLASHING.has(rideStageAt(ride));
}

export function skyStateOf(state: AssemblyState, stillness: boolean): SkyState {
  const { view, shown, storm, tornado, air, sun, glass } = state;
  return {
    storm: {
      shearMs: air.shearMs,
      baseM: storm.baseM,
      topM: storm.topM,
      anvilM: storm.anvilM,
      rain: storm.rain * (shown === 'elReno' ? WIDEST_RAIN : 1),
      veil: shown === 'elReno' ? 0 : tornado.rainWrap,
      wall: wallOf(state),
      slot: 1,
      glass,
      flashes: !stillness && isFlashing(state) ? 1 : 0,
      clearing: storm.clearing,
      curtain: curtainOf(state),
      gathered: view === 'ring' ? 1 : 0,
    },
    funnel: {
      reach: tornado.reach,
      ...widthsOf(state),
      ringWideM: tornado.ringM,
      foot: tornado.foot,
      bend: tornado.bend,
      rope: tornado.rope,
      torn: tornado.torn,
      hollow: tornado.hollow,
      body: bodyOf(state),
      split: tornado.vortices > 1 ? tornado.split : 0,
      broken: smoothstep(state.minutes, BREAKS.from, BREAKS.to),
      windMs: tornado.windMs,
    },
    dust: {
      amount: tornado.dust * Math.min(1, DUST.thickM / Math.max(tornado.dustM, 1)),
      wideM: tornado.dustM,
      highM: dustHighM(tornado.dustM),
    },
    air: {
      warm: WITHOUT_WARM.has(view) ? 0 : air.shown * air.warm,
      cool: WITHOUT_COOL.has(view) ? 0 : air.shown * air.cool,
      ring: view === 'ring' ? 0 : air.shown * (1 - smoothstep(tornado.ringM, BAND.from, BAND.gone)),
      sinking: sinkingOf(state),
    },
    sun: { azimuthDeg: sun.azimuthDeg, elevationDeg: sun.elevationDeg },
  };
}

export function ladderless(state: AssemblyState): AssemblyState {
  const { air, ride } = state;
  if (!air.ladder || ride === null || rideStageAt(ride) === 'above') return state;
  return { ...state, air: { ...air, ladder: false } };
}
