import type { Group, Object3D } from 'three';
import { smoothstep, toRadians } from '@core/math';
import type { MokaPose } from '../../../ids';
import { cycleShare, hash } from '../effects/clock';
import { Droplets } from '../effects/droplets';
import { Steam, vapourTexture } from '../effects/steam';
import type { PartContext } from '../context';
import { MOKA_FINISHES } from './mokaFinishes';
import { BOILER_FLOOR_Y, CHAMBER_FLOOR_Y, COLUMN_RADII, COLUMN_WINDOW } from './profiles';

export interface MokaLevels {
  readonly boiler: number;
  readonly coffee: number;
}

const SPURT = {
  count: 16,
  period: 0.5,
  life: 0.45,
  gravity: 0.6,
  rise: [0.11, 0.05],
  reach: [0.045, 0.03],
  size: [0.0005, 0.0005],
  depth: 0.004,
} as const;

const WELL = { blobs: 2, swell: 0.25, rate: 9, size: 0.0012, stretch: 1.5, gap: 0.0005 } as const;
const RUN = {
  count: 8,
  period: 0.8,
  speed: 0.06,
  size: 0.0008,
  stretch: 2.4,
  gap: 0.0011,
} as const;
const FACE_Z = 0.0004;

const BUBBLE = {
  count: 30,
  span: [0.005, 0.034],
  period: [0.9, 0.9],
  grow: 0.45,
  rise: 0.028,
  size: 0.0009,
  heat: [0.3, 0.95],
} as const;

const VAPOUR = { sizeM: 0.03, chamber: 12, jets: 8 } as const;
const CHAMBER_STEAM = { period: 2.4, span: [0.012, 0.03], alpha: 0.45, depth: 0.016 } as const;
const CHAMBER_TOP_Y = 0.19;
const JET = { period: 0.6, reach: 0.016, rise: 0.012, alpha: 0.55 } as const;

const WISP = {
  count: 24,
  period: 2.4,
  sizeM: 0.12,
  rise: 0.08,
  drift: 0.016,
  alpha: 0.32,
} as const;
const WISP_SOURCES = [
  [0.057, 0.194],
  [0.03, 0.2],
  [-0.03, 0.2],
  [0.045, 0.193],
] as const;
const WARM_STEAM = { full: 0.35, share: 0.7 } as const;

const RATTLE = { maxDeg: 2.2, period: 0.26, sharpness: 6 } as const;
const WINDOW_Y = (COLUMN_WINDOW[0] + COLUMN_WINDOW[1]) / 2;

function spread([base, extra]: readonly [number, number], seed: number): number {
  return base + extra * hash(seed);
}

function sideOf(index: number): number {
  return index % 2 === 0 ? 1 : -1;
}

export function lidTilt(sputter: number, seconds: number): number {
  if (sputter <= 0) return 0;
  const beat = Math.floor(seconds / RATTLE.period);
  const lift = Math.sin(Math.PI * cycleShare(seconds, RATTLE.period)) ** RATTLE.sharpness;
  return toRadians(RATTLE.maxDeg) * sputter * hash(beat + 61) ** 2 * lift;
}

export class MokaEffects {
  readonly objects: readonly Object3D[];
  private readonly drops: Droplets;
  private readonly bubbles: Droplets;
  private readonly vapour: Steam;
  private readonly wisps: Steam;

  constructor(context: PartContext, root: Group) {
    const texture = vapourTexture(context);
    this.drops = new Droplets(
      context,
      'mokaColumn',
      'coffee',
      SPURT.count + RUN.count + WELL.blobs,
    );
    this.bubbles = new Droplets(context, 'mokaBoiler', MOKA_FINISHES.bubble, BUBBLE.count);
    this.vapour = new Steam(
      context,
      'mokaTopChamber',
      VAPOUR.chamber + VAPOUR.jets,
      VAPOUR.sizeM,
      texture,
    );
    this.wisps = new Steam(context, 'mokaPot', WISP.count, WISP.sizeM, texture);
    this.objects = [this.drops.mesh, this.bubbles.mesh, this.vapour.points, this.wisps.points];
    root.add(...this.objects);
  }

  setState(pose: MokaPose, seconds: number, levels: MokaLevels): void {
    this.drops.begin();
    this.addWelling(pose.columnFlow, seconds, levels.coffee);
    this.addSpurts(pose.sputter, seconds);
    this.drops.end();
    this.setBubbles(
      Math.max(smoothstep(pose.waterTint, ...BUBBLE.heat), pose.sputter),
      seconds,
      levels.boiler,
    );
    const warm = pose.topCoffee > 0 ? smoothstep(pose.topCoffee, 0, WARM_STEAM.full) : 0;
    this.vapour.begin();
    this.addChamberSteam(warm, seconds, levels.coffee);
    this.addJets(pose.sputter, seconds);
    this.vapour.end();
    this.setWisps(Math.max(pose.sputter, warm * WARM_STEAM.share), seconds);
  }

  private addWelling(flow: number, seconds: number, coffee: number): void {
    if (flow <= 0) return;
    for (let index = 0; index < WELL.blobs; index += 1) {
      const side = sideOf(index);
      const swell = 1 + WELL.swell * Math.sin(WELL.rate * seconds + side);
      const size = WELL.size * flow * swell;
      const x = side * (COLUMN_RADII.outer + WELL.gap);
      this.drops.add(x, WINDOW_Y, FACE_Z, size, size * WELL.stretch, size);
    }
    for (let index = 0; index < RUN.count; index += 1) {
      const share = cycleShare(seconds, RUN.period, hash(index + 3));
      const y = COLUMN_WINDOW[0] - RUN.speed * RUN.period * share;
      if (y < Math.max(coffee, CHAMBER_FLOOR_Y)) continue;
      const x = sideOf(index) * (COLUMN_RADII.outer + RUN.gap);
      const size = RUN.size * flow;
      this.drops.add(x, y, FACE_Z, size, size * RUN.stretch, size);
    }
  }

  private addSpurts(sputter: number, seconds: number): void {
    if (sputter <= 0) return;
    for (let index = 0; index < SPURT.count; index += 1) {
      const time = cycleShare(seconds, SPURT.period, hash(index)) * SPURT.period;
      if (time > SPURT.life) continue;
      const x = sideOf(index) * (COLUMN_RADII.outer + spread(SPURT.reach, index + 7) * time);
      const rise = spread(SPURT.rise, index + 13);
      const y = WINDOW_Y + rise * time - (SPURT.gravity * time * time) / 2;
      const size = spread(SPURT.size, index + 19) * sputter;
      this.drops.add(x, y, -SPURT.depth * hash(index + 23), size);
    }
  }

  private setBubbles(heat: number, seconds: number, boiler: number): void {
    this.bubbles.begin();
    const shown = Math.round(BUBBLE.count * heat);
    for (let index = 0; index < shown; index += 1) {
      const share = cycleShare(seconds, spread(BUBBLE.period, index + 71), hash(index + 73));
      const growth = Math.min(share / BUBBLE.grow, 1);
      const climb = Math.max(share - BUBBLE.grow, 0) / (1 - BUBBLE.grow);
      const size = BUBBLE.size * (0.4 + 0.6 * growth) * (0.6 + 0.4 * hash(index + 79));
      const y = BOILER_FLOOR_Y + size + BUBBLE.rise * heat * climb * climb;
      if (y + size > boiler) continue;
      const x = sideOf(index) * spread(BUBBLE.span, index + 83);
      this.bubbles.add(x, y, FACE_Z, size);
    }
    this.bubbles.end();
  }

  private addChamberSteam(warm: number, seconds: number, coffee: number): void {
    for (let index = 0; warm > 0 && index < VAPOUR.chamber; index += 1) {
      const share = cycleShare(seconds, CHAMBER_STEAM.period, hash(index + 89));
      const base = Math.max(coffee, CHAMBER_FLOOR_Y);
      const x = sideOf(index) * spread(CHAMBER_STEAM.span, index + 97);
      const y = base + (CHAMBER_TOP_Y - base) * share;
      const alpha = CHAMBER_STEAM.alpha * warm * Math.sin(Math.PI * share);
      this.vapour.add(x, y, -CHAMBER_STEAM.depth * hash(index + 101), alpha);
    }
  }

  private addJets(sputter: number, seconds: number): void {
    for (let index = 0; sputter > 0 && index < VAPOUR.jets; index += 1) {
      const share = cycleShare(seconds, JET.period, hash(index + 31));
      const x = sideOf(index) * (COLUMN_RADII.cap + JET.reach * share);
      const alpha = JET.alpha * sputter * (1 - share);
      this.vapour.add(x, WINDOW_Y + JET.rise * share, -0.004 * hash(index + 37), alpha);
    }
  }

  private setWisps(strength: number, seconds: number): void {
    this.wisps.begin();
    for (let index = 0; strength > 0 && index < WISP.count; index += 1) {
      const share = cycleShare(seconds, WISP.period, hash(index + 41));
      const [x, y] = WISP_SOURCES[index % WISP_SOURCES.length];
      const drift = WISP.drift * share * (hash(index + 43) - 0.3);
      const alpha = WISP.alpha * strength * Math.sin(Math.PI * share);
      this.wisps.add(x + drift, y + WISP.rise * share, -0.01 * hash(index + 47), alpha);
    }
    this.wisps.end();
  }
}
