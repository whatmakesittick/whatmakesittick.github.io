import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4 } from 'three';
import type { BufferGeometry, Material } from 'three';
import { FULL_TURN } from '@core/math';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import type { Side } from '../../../ids';
import { BLADE_COUNT } from '../../../model/scale';
import type { PartContext } from '../context';
import { RENDER_ORDER } from './constants';

const HIDDEN = 0.01;
const SPACING = FULL_TURN / BLADE_COUNT;

export function fadeBlades<M extends Material>(material: M): M {
  return chainShaderPatch(material, 'bladeFade', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float instanceAlpha;\nvarying float vInstanceAlpha;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvInstanceAlpha = instanceAlpha;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vInstanceAlpha;')
      .replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4( diffuse, opacity * vInstanceAlpha );',
      );
  });
}

export class BladeSet {
  readonly mesh: InstancedMesh;
  private readonly alpha: InstancedBufferAttribute;
  private readonly spin = new Matrix4();
  private readonly pitch = new Matrix4();
  private readonly out = new Matrix4();
  private readonly zero = new Matrix4().makeScale(0, 0, 0);

  constructor(context: PartContext, geometry: BufferGeometry, material: Material, rotors: number) {
    const count = rotors * BLADE_COUNT;
    this.alpha = new InstancedBufferAttribute(new Float32Array(count).fill(1), 1);
    this.alpha.setUsage(DynamicDrawUsage);
    geometry.setAttribute('instanceAlpha', this.alpha);
    this.mesh = new InstancedMesh(context.tracker.track(geometry), material, count);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = RENDER_ORDER.blades;
  }

  place(slot: number, rotor: Matrix4, angle: number, pitch: number, hand: Side, alpha: number) {
    for (let blade = 0; blade < BLADE_COUNT; blade += 1) {
      const index = slot * BLADE_COUNT + blade;
      this.alpha.setX(index, alpha);
      if (alpha < HIDDEN) {
        this.mesh.setMatrixAt(index, this.zero);
        continue;
      }
      this.spin.makeRotationX(angle + blade * SPACING);
      this.pitch.makeRotationY(hand * pitch);
      this.out.multiplyMatrices(rotor, this.spin).multiply(this.pitch);
      this.mesh.setMatrixAt(index, this.out);
    }
    this.alpha.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
