import {
  DoubleSide,
  InstancedBufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector4,
} from 'three';
import { seededRandom } from '@core/random';
import type { AssemblyState } from '../../../ids';
import { funnelAxisAt } from '../../../model';
import { LAYERS } from '../../constants';
import type { Thing, ThingContext } from '../thing';
import { WHIRL_FRAGMENT, WHIRL_VERTEX } from './whirlShader';
import { GLOWING, fitPixel, strip } from './strips';

const COUNT = { software: 40, small: 60, full: 90 } as const;
const SEED = 83;
const PIECES = 6;
const REACH_M = 300;
const SIZE = { leastM: 0.9, moreM: 3.2, rare: 2.2 } as const;
const SLIM = { least: 0.16, more: 0.55 } as const;

export class Whirl implements Thing {
  readonly root: Mesh;
  private readonly pixel = new Vector2(1, 1);
  private readonly centre = new Vector4();
  private readonly turns = new Vector4(1, 1, 0, REACH_M);
  private readonly material: ShaderMaterial;
  private readonly landAt: ThingContext['landAt'];

  constructor({ quality, shared, landAt }: ThingContext) {
    this.landAt = landAt;
    const random = seededRandom(SEED);
    const count = COUNT[quality];
    const geometry = strip(PIECES);
    const flights = Float32Array.from({ length: count * 4 }, () => random());
    const pieces = Array.from({ length: count }, () => [
      SIZE.leastM + SIZE.moreM * random() ** SIZE.rare,
      SLIM.least + SLIM.more * random(),
      random(),
      random(),
    ]);
    geometry.setAttribute('aFlight', new InstancedBufferAttribute(flights, 4));
    geometry.setAttribute(
      'aPiece',
      new InstancedBufferAttribute(new Float32Array(pieces.flat()), 4),
    );
    geometry.instanceCount = count;
    this.material = new ShaderMaterial({
      ...GLOWING,
      side: DoubleSide,
      vertexShader: WHIRL_VERTEX,
      fragmentShader: WHIRL_FRAGMENT,
      uniforms: {
        ...shared,
        uPixel: { value: this.pixel },
        uCentre: { value: this.centre },
        uTurns: { value: this.turns },
      },
    });
    this.root = new Mesh(geometry, this.material);
    this.root.name = 'whirl';
    this.root.frustumCulled = false;
    this.root.raycast = () => undefined;
    this.root.renderOrder = LAYERS.marks;
    this.root.onBeforeRender = (renderer) => fitPixel(this.pixel, renderer);
  }

  take({ view, tornado, storm }: AssemblyState): void {
    this.root.visible = view === 'inside';
    if (!this.root.visible) return;
    const low = funnelAxisAt(tornado, storm.baseM, 0);
    this.centre.set(...low, ...funnelAxisAt(tornado, storm.baseM, REACH_M));
    this.turns.set(tornado.footM / 2, tornado.windMs, this.landAt(...low), REACH_M);
  }

  update(): boolean {
    return false;
  }

  dispose(): void {
    this.root.geometry.dispose();
    this.material.dispose();
  }
}
