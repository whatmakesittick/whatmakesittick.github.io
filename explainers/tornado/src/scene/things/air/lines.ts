import { DoubleSide, InstancedBufferAttribute, Mesh, ShaderMaterial, Vector2 } from 'three';
import type { Point } from '../../../ids';
import { LAYERS } from '../../constants';
import { LINE_FRAGMENT, LINE_VERTEX } from './airShader';
import { GLOWING, fitPixel, strip } from './strips';

export interface Line {
  readonly from: Point;
  readonly to: Point;
  readonly px: number;
  readonly share: number;
  readonly dashes?: number;
}

const PER_LINE = 3;

export class PixelLines {
  readonly mesh: Mesh;
  private readonly pixel = new Vector2(1, 1);
  private readonly shown = { value: 1 };
  private readonly geometry = strip(1);
  private readonly material: ShaderMaterial;
  private readonly attributes: Readonly<
    Record<'aFrom' | 'aTo' | 'aLook', InstancedBufferAttribute>
  >;

  constructor(name: string, most: number) {
    const own = () => new InstancedBufferAttribute(new Float32Array(most * PER_LINE), PER_LINE);
    this.attributes = { aFrom: own(), aTo: own(), aLook: own() };
    Object.entries(this.attributes).forEach(([key, attribute]) =>
      this.geometry.setAttribute(key, attribute),
    );
    this.geometry.instanceCount = 0;
    this.material = new ShaderMaterial({
      ...GLOWING,
      side: DoubleSide,
      depthTest: false,
      vertexShader: LINE_VERTEX,
      fragmentShader: LINE_FRAGMENT,
      uniforms: { uPixel: { value: this.pixel }, uShare: this.shown },
    });
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => undefined;
    this.mesh.renderOrder = LAYERS.marks;
    this.mesh.onBeforeRender = (renderer) => fitPixel(this.pixel, renderer);
  }

  set share(share: number) {
    this.shown.value = share;
  }

  draw(lines: readonly Line[]): void {
    const { aFrom, aTo, aLook } = this.attributes;
    lines.forEach(({ from, to, px, share, dashes = 0 }, index) => {
      aFrom.setXYZ(index, ...from);
      aTo.setXYZ(index, ...to);
      aLook.setXYZ(index, px, share, dashes);
    });
    Object.values(this.attributes).forEach((attribute) => {
      attribute.needsUpdate = true;
    });
    this.geometry.instanceCount = lines.length;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
