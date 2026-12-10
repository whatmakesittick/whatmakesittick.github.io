import { RingGeometry } from 'three';
import type { Group, Object3D } from 'three';
import { lerp } from '@core/math';
import type { DripPose } from '../../../ids';
import { cycleShare, hash } from '../effects/clock';
import { Droplets } from '../effects/droplets';
import { Steam, vapourTexture } from '../effects/steam';
import type { PartContext } from '../context';
import { FOAM_FINISH } from './dripFinishes';
import { radiusAt } from './dripShapes';
import { CARAFE_COFFEE, CARAFE_LID } from './profiles';

const RING = { inner: 0.93, segments: 24, lift: 0.0004, inset: 0.0008 } as const;
const RIPPLE = { count: 4, period: 0.7, from: 0.003, to: 0.034, fade: 0.8 } as const;
const WISP = { count: 8, sizeM: 0.04, period: 2.4, reach: 0.04, alpha: 0.6, heat: 1.5 };
const MIN_COFFEE = 0.02;
const LID_UNDER_Y = Math.min(...CARAFE_LID.map(([, y]) => y));

export class CarafeEffects {
  readonly objects: readonly Object3D[];
  private readonly rings: Droplets;
  private readonly steam: Steam;
  private readonly x: number;

  constructor(context: PartContext, root: Group, x: number) {
    this.x = x;
    const ring = new RingGeometry(RING.inner, 1, RING.segments, 1, 0, Math.PI);
    ring.rotateX(-Math.PI / 2);
    this.rings = new Droplets(context, 'dripCarafe', FOAM_FINISH, RIPPLE.count + 1, ring);
    this.steam = new Steam(context, 'dripCarafe', WISP.count, WISP.sizeM, vapourTexture(context));
    this.objects = [this.rings.mesh, this.steam.points];
    root.add(...this.objects);
  }

  setState(seconds: number, level: number, pose: DripPose): void {
    const filled = pose.carafeCoffee > MIN_COFFEE;
    this.rings.begin();
    if (filled) this.addRings(seconds, level, pose.carafeFlow > 0);
    this.rings.end();
    this.steam.begin();
    const hot = filled ? Math.min(1, pose.heat * WISP.heat) : 0;
    for (let index = 0; hot > 0 && index < WISP.count; index += 1) {
      const share = cycleShare(seconds, WISP.period, hash(index));
      const reach = WISP.reach * Math.sqrt(hash(index + WISP.count));
      const angle = Math.PI * (1 + hash(index + 2 * WISP.count));
      const y = lerp(level, LID_UNDER_Y, share);
      const alpha = WISP.alpha * hot * Math.sin(Math.PI * share);
      this.steam.add(this.x + reach * Math.cos(angle), y, reach * Math.sin(angle), alpha);
    }
    this.steam.end();
  }

  private addRings(seconds: number, level: number, pouring: boolean): void {
    const y = level + RING.lift;
    const wall = radiusAt(CARAFE_COFFEE, level) - RING.inset;
    this.rings.add(this.x, y, 0, wall);
    for (let index = 0; pouring && index < RIPPLE.count; index += 1) {
      const share = cycleShare(seconds, RIPPLE.period, index / RIPPLE.count);
      const radius = Math.min(lerp(RIPPLE.from, RIPPLE.to, share), wall);
      if (share < RIPPLE.fade) this.rings.add(this.x, y, 0, radius);
    }
  }
}
