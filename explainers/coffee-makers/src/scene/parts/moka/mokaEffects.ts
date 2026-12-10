import type { Group, Object3D } from 'three';
import type { MokaPose } from '../../../ids';
import { cycleShare, hash } from '../effects/clock';
import { Droplets } from '../effects/droplets';
import { Steam, vapourTexture } from '../effects/steam';
import type { PartContext } from '../context';
import { COLUMN_RADII, COLUMN_WINDOW } from './profiles';

const SPURT = {
  count: 14,
  period: 0.5,
  life: 0.45,
  gravity: 0.6,
  rise: [0.11, 0.05],
  reach: [0.045, 0.03],
  size: [0.0011, 0.0007],
  depth: 0.004,
} as const;

const PUFF = { count: 10, period: 1, sizeM: 0.018, rise: 0.026, alpha: 0.4 } as const;
const WISP = { count: 24, period: 2, sizeM: 0.12, rise: 0.07, drift: 0.016, alpha: 0.3 } as const;
const WISP_SOURCES = [
  [0.057, 0.194],
  [0.03, 0.2],
  [-0.03, 0.2],
  [0.045, 0.193],
] as const;
const WINDOW_Y = (COLUMN_WINDOW[0] + COLUMN_WINDOW[1]) / 2;

function spread([base, extra]: readonly [number, number], seed: number): number {
  return base + extra * hash(seed);
}

export class MokaEffects {
  readonly objects: readonly Object3D[];
  private readonly spurts: Droplets;
  private readonly puffs: Steam;
  private readonly wisps: Steam;

  constructor(context: PartContext, root: Group) {
    this.spurts = new Droplets(context, 'mokaColumn', 'coffee', SPURT.count);
    this.puffs = new Steam(context, 'mokaColumn', PUFF.count, PUFF.sizeM);
    this.wisps = new Steam(context, 'mokaPot', WISP.count, WISP.sizeM, vapourTexture(context));
    this.objects = [this.spurts.mesh, this.puffs.points, this.wisps.points];
    root.add(...this.objects);
  }

  setState(pose: MokaPose, seconds: number): void {
    this.setSpurts(pose.sputter, seconds);
    this.setPuffs(pose.sputter, seconds);
    this.setWisps(pose.sputter, seconds);
  }

  private setSpurts(sputter: number, seconds: number): void {
    this.spurts.begin();
    if (sputter > 0) {
      for (let index = 0; index < SPURT.count; index += 1) {
        const time = cycleShare(seconds, SPURT.period, hash(index)) * SPURT.period;
        if (time > SPURT.life) continue;
        const side = index % 2 === 0 ? 1 : -1;
        const x = side * (COLUMN_RADII.outer + spread(SPURT.reach, index + 7) * time);
        const rise = spread(SPURT.rise, index + 13);
        const y = WINDOW_Y + rise * time - (SPURT.gravity * time * time) / 2;
        const size = spread(SPURT.size, index + 19) * sputter;
        this.spurts.add(x, y, -SPURT.depth * hash(index + 23), size);
      }
    }
    this.spurts.end();
  }

  private setPuffs(sputter: number, seconds: number): void {
    this.puffs.begin();
    for (let index = 0; sputter > 0 && index < PUFF.count; index += 1) {
      const share = cycleShare(seconds, PUFF.period, hash(index + 31));
      const side = index % 2 === 0 ? 1 : -1;
      const x = side * (COLUMN_RADII.cap + 0.01 * share);
      const alpha = PUFF.alpha * sputter * Math.sin(Math.PI * share);
      this.puffs.add(x, WINDOW_Y + PUFF.rise * share, -0.006 * hash(index + 37), alpha);
    }
    this.puffs.end();
  }

  private setWisps(sputter: number, seconds: number): void {
    this.wisps.begin();
    for (let index = 0; sputter > 0 && index < WISP.count; index += 1) {
      const share = cycleShare(seconds, WISP.period, hash(index + 41));
      const [x, y] = WISP_SOURCES[index % WISP_SOURCES.length];
      const drift = WISP.drift * share * (hash(index + 43) - 0.3);
      const alpha = WISP.alpha * sputter * Math.sin(Math.PI * share);
      this.wisps.add(x + drift, y + WISP.rise * share, -0.01 * hash(index + 47), alpha);
    }
    this.wisps.end();
  }
}
