import { RingGeometry } from 'three';
import type { Group, Object3D } from 'three';
import { lerp } from '@core/math';
import type { DripPose } from '../../../ids';
import { cycleShare } from '../effects/clock';
import { Droplets } from '../effects/droplets';
import type { PartContext } from '../context';
import { FOAM_FINISH } from './dripFinishes';
import { radiusAt } from './dripShapes';
import { CARAFE_COFFEE } from './profiles';

const RING = { inner: 0.93, segments: 24, lift: 0.0004, inset: 0.0008 } as const;
const RIPPLE = { count: 4, period: 0.7, from: 0.003, to: 0.034, fade: 0.8 } as const;
const MIN_COFFEE = 0.02;

export class CarafeEffects {
  readonly objects: readonly Object3D[];
  private readonly rings: Droplets;
  private readonly x: number;

  constructor(context: PartContext, root: Group, x: number) {
    this.x = x;
    const ring = new RingGeometry(RING.inner, 1, RING.segments, 1, 0, Math.PI);
    ring.rotateX(-Math.PI / 2);
    this.rings = new Droplets(context, 'dripCarafe', FOAM_FINISH, RIPPLE.count + 1, ring);
    this.objects = [this.rings.mesh];
    root.add(this.rings.mesh);
  }

  setState(seconds: number, level: number, pose: DripPose): void {
    this.rings.begin();
    if (pose.carafeCoffee > MIN_COFFEE) this.addRings(seconds, level, pose.carafeFlow > 0);
    this.rings.end();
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
