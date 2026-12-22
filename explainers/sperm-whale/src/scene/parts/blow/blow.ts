import { Group, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, Vector3 } from 'three';
import { clamp } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { BlowReading } from '../../../ids';
import type { PartContext } from '../context';
import { createBlowMaterial } from './blowMaterial';
import { makeParticles, sampleParticle } from './blowParticles';
import type { BlowSample, Particle } from './blowParticles';

export { sampleParticle };
export type { BlowSample };

const BLOW_ORDER = 8;
const SPRAY_TINT = '#f3f7fa';
const SHADE_LOW = 0.55;
const SHADE_HEIGHT_M = 3;
const VECTOR_SIZE = 3;

class PuffBuffers {
  readonly centre: InstancedBufferAttribute;
  readonly stretch: InstancedBufferAttribute;
  readonly width: InstancedBufferAttribute;
  readonly alpha: InstancedBufferAttribute;
  readonly seed: InstancedBufferAttribute;
  readonly shade: InstancedBufferAttribute;

  constructor(count: number) {
    const vectors = () =>
      new InstancedBufferAttribute(new Float32Array(count * VECTOR_SIZE), VECTOR_SIZE);
    const scalars = () => new InstancedBufferAttribute(new Float32Array(count), 1);
    this.centre = vectors();
    this.stretch = vectors();
    this.width = scalars();
    this.alpha = scalars();
    this.seed = scalars();
    this.shade = scalars();
  }

  attachTo(geometry: PlaneGeometry): void {
    geometry.setAttribute('aCentre', this.centre);
    geometry.setAttribute('aStretch', this.stretch);
    geometry.setAttribute('aWidth', this.width);
    geometry.setAttribute('aAlpha', this.alpha);
    geometry.setAttribute('aSeed', this.seed);
    geometry.setAttribute('aShade', this.shade);
  }

  markChanged(): void {
    this.centre.needsUpdate = true;
    this.stretch.needsUpdate = true;
    this.width.needsUpdate = true;
    this.alpha.needsUpdate = true;
    this.shade.needsUpdate = true;
  }
}

function shadeAt(heightM: number): number {
  return SHADE_LOW + (1 - SHADE_LOW) * clamp(heightM / SHADE_HEIGHT_M, 0, 1);
}

export class Blow {
  readonly root = new Group();
  private readonly buffers: PuffBuffers;
  private readonly particles: Particle[];
  private readonly scale: number;
  private readonly sample: BlowSample = {
    position: new Vector3(),
    stretch: new Vector3(),
    width: 0,
    alpha: 0,
  };

  constructor(context: PartContext, name: string, count: number, scale: number) {
    this.scale = scale;
    this.particles = makeParticles(count);
    this.buffers = new PuffBuffers(count);
    const geometry = context.tracker.track(new PlaneGeometry(1, 1));
    this.buffers.attachTo(geometry);
    this.particles.forEach((particle, index) => this.buffers.seed.setX(index, particle.noiseSeed));
    const material = registered(context, UNDIMMED_GROUP, createBlowMaterial(SPRAY_TINT));
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    mesh.renderOrder = BLOW_ORDER;
    context.tracker.track(mesh);
    this.root.name = name;
    this.root.add(mesh);
    this.root.visible = false;
  }

  show(reading: BlowReading | null, waterlineY: number): void {
    this.root.visible = reading !== null;
    if (!reading) return;
    const { buffers, sample } = this;
    this.particles.forEach((particle, index) => {
      sampleParticle(particle, reading, this.scale, sample);
      const { position, stretch } = sample;
      const above = position.y > waterlineY;
      buffers.centre.setXYZ(index, position.x, position.y, position.z);
      buffers.stretch.setXYZ(index, stretch.x, stretch.y, stretch.z);
      buffers.width.setX(index, sample.width);
      buffers.alpha.setX(index, above ? sample.alpha : 0);
      buffers.shade.setX(index, shadeAt(position.y));
    });
    buffers.markChanged();
  }
}
