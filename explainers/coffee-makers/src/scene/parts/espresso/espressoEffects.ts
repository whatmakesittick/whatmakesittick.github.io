import { Vector3 } from 'three';
import type { Group, Object3D } from 'three';
import type { EspressoPose } from '../../../ids';
import { bentPath } from '../../geometry/sweep';
import { cycleShare, hash } from '../effects/clock';
import { Droplets } from '../effects/droplets';
import { Steam } from '../effects/steam';
import type { PartContext } from '../context';
import { BEND, PIPE_RUNS } from './plumbing';

const TRICKLE = { count: 7, period: 1, pipeShare: 0.8, size: 0.0019, fallM: 0.031 } as const;
const BURST = { count: 10, period: 0.5, pipeShare: 0.65, size: 0.0024, spread: 0.034 } as const;
const PUFF = { count: 12, period: 1, sizeM: 0.018, rise: 0.07, drift: 0.03, alpha: 0.65 } as const;
const TRAY_FLOOR_Y = 0.005;
const point = new Vector3();

export class EspressoEffects {
  readonly objects: readonly Object3D[];
  private readonly drops: Droplets;
  private readonly puff: Steam;
  private readonly returnPath = bentPath(PIPE_RUNS.opvReturn, BEND);
  private readonly drainPath = bentPath(PIPE_RUNS.exhaust, BEND);
  private readonly returnEnd = this.returnPath.getPointAt(1);
  private readonly drainEnd = this.drainPath.getPointAt(1);

  constructor(context: PartContext, root: Group) {
    this.drops = new Droplets(context, 'espressoMachine', 'water', TRICKLE.count + BURST.count);
    this.puff = new Steam(context, 'espressoMachine', PUFF.count, PUFF.sizeM);
    this.objects = [this.drops.mesh, this.puff.points];
    root.add(...this.objects);
  }

  setState(pose: EspressoPose, seconds: number): void {
    this.drops.begin();
    if (pose.bypass > 0) this.addTrickle(pose.bypass, seconds);
    if (pose.venting > 0) this.addBurst(pose.venting, seconds);
    this.drops.end();
    this.setPuff(pose.venting, seconds);
  }

  private addTrickle(bypass: number, seconds: number): void {
    const size = TRICKLE.size * Math.sqrt(bypass);
    for (let index = 0; index < TRICKLE.count; index += 1) {
      const share = cycleShare(seconds, TRICKLE.period, index / TRICKLE.count);
      if (share < TRICKLE.pipeShare) {
        this.returnPath.getPointAt(share / TRICKLE.pipeShare, point);
        this.drops.add(point.x, point.y, 0, size);
        continue;
      }
      const fall = (share - TRICKLE.pipeShare) / (1 - TRICKLE.pipeShare);
      this.drops.add(this.returnEnd.x, this.returnEnd.y - TRICKLE.fallM * fall * fall, 0, size);
    }
  }

  private addBurst(venting: number, seconds: number): void {
    const size = BURST.size * Math.sqrt(venting);
    for (let index = 0; index < BURST.count; index += 1) {
      const share = cycleShare(seconds, BURST.period, index / BURST.count);
      if (share < BURST.pipeShare) {
        this.drainPath.getPointAt((share / BURST.pipeShare) ** 1.4, point);
        this.drops.add(point.x, point.y, 0, size, size * 1.6, size);
        continue;
      }
      const splash = (share - BURST.pipeShare) / (1 - BURST.pipeShare);
      const side = (hash(index + 3) - 0.6) * BURST.spread * splash;
      const y = this.drainEnd.y - (this.drainEnd.y - TRAY_FLOOR_Y) * Math.sqrt(splash);
      this.drops.add(this.drainEnd.x + side, y, -0.02 * hash(index + 5) * splash, size * 0.8);
    }
  }

  private setPuff(venting: number, seconds: number): void {
    this.puff.begin();
    for (let index = 0; venting > 0 && index < PUFF.count; index += 1) {
      const share = cycleShare(seconds, PUFF.period, hash(index + 11));
      const x = this.drainEnd.x - PUFF.drift * share * hash(index + 13);
      const z = -0.03 * hash(index + 17);
      const alpha = PUFF.alpha * venting * Math.sin(Math.PI * share);
      this.puff.add(x, TRAY_FLOOR_Y + 0.01 + PUFF.rise * share, z, alpha);
    }
    this.puff.end();
  }
}
