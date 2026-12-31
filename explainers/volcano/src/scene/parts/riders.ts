import type { Object3D } from 'three';
import type { Point } from '../../ids';
import type { Air } from './air';
import type { Terrain } from './terrain';

interface Rider {
  readonly object: Object3D;
  readonly over: number;
  readonly fixed: boolean;
}

export class Riders {
  private readonly riders: Rider[] = [];
  private readonly air: Air;
  private readonly terrain: Terrain;

  constructor(air: Air, terrain: Terrain) {
    this.air = air;
    this.terrain = terrain;
  }

  lift<O extends Object3D>(object: O): O {
    this.riders.push({ object, over: object.position.y, fixed: true });
    return object;
  }

  stand<O extends Object3D>(object: O, over = 0): O {
    this.riders.push({ object, over, fixed: false });
    return object;
  }

  place(): void {
    this.riders.forEach(({ object, over, fixed }) => {
      const { x, z } = object.position;
      const ground = fixed ? 0 : this.terrain.groundAt(x, z);
      object.position.y = ground + over + this.air.liftAt(x, z);
    });
  }
}

export function moveTo(object: Object3D, [x, , z]: Point): void {
  object.position.x = x;
  object.position.z = z;
}
