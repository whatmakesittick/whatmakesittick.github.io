import { DoubleSide, InstancedBufferAttribute, Mesh, ShaderMaterial, Vector2 } from 'three';
import type { AssemblyState, Plan } from '../../../ids';
import { LADDER_HEIGHTS_M, windLadder } from '../../../model';
import { LAYERS } from '../../constants';
import type { Thing, ThingContext } from '../thing';
import { ARROW_FRAGMENT, ARROW_VERTEX } from './airShader';
import { GLOWING, fitPixel, strip } from './strips';

export const LADDER_AT: Plan = [-5600, 3200];

const METRES_PER_MS = 145;
const SHORTEST_M = 750;
const POLE_OVER_M = 500;
const PIECES = 1;
const ALONG = 4;

export class WindLadder implements Thing {
  readonly root: Mesh;
  private readonly pixel = new Vector2(1, 1);
  private readonly along: InstancedBufferAttribute;
  private readonly material: ShaderMaterial;
  private shearMs = -1;

  constructor({ landAt }: ThingContext) {
    const ground = landAt(...LADDER_AT);
    const [x, z] = LADDER_AT;
    const top = Math.max(...LADDER_HEIGHTS_M) + POLE_OVER_M;
    const geometry = strip(PIECES);
    const from = [x, ground, z, ...LADDER_HEIGHTS_M.flatMap((heightM) => [x, heightM, z])];
    const along = new Float32Array((LADDER_HEIGHTS_M.length + 1) * ALONG);
    along.set([0, top - ground, 0, 1]);
    this.along = new InstancedBufferAttribute(along, ALONG);
    geometry.setAttribute('aFrom', new InstancedBufferAttribute(new Float32Array(from), 3));
    geometry.setAttribute('aAlong', this.along);
    geometry.instanceCount = LADDER_HEIGHTS_M.length + 1;
    this.material = new ShaderMaterial({
      ...GLOWING,
      side: DoubleSide,
      vertexShader: ARROW_VERTEX,
      fragmentShader: ARROW_FRAGMENT,
      uniforms: { uPixel: { value: this.pixel } },
    });
    this.root = new Mesh(geometry, this.material);
    this.root.name = 'windLadder';
    this.root.frustumCulled = false;
    this.root.raycast = () => undefined;
    this.root.renderOrder = LAYERS.marks;
    this.root.onBeforeRender = (renderer) => fitPixel(this.pixel, renderer);
  }

  take({ air }: AssemblyState): void {
    this.root.visible = air.ladder;
    if (!air.ladder || air.shearMs === this.shearMs) return;
    this.shearMs = air.shearMs;
    windLadder(air.shearMs).forEach(({ along, speedMs }, step) => {
      const long = Math.max(speedMs * METRES_PER_MS, SHORTEST_M) / Math.max(speedMs, 1e-3);
      this.along.setXYZW(step + 1, along[0] * long, 0, along[1] * long, 0);
    });
    this.along.needsUpdate = true;
  }

  update(): boolean {
    return false;
  }

  dispose(): void {
    this.root.geometry.dispose();
    this.material.dispose();
  }
}
