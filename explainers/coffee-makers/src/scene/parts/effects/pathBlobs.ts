import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Vector3 } from 'three';
import type { Curve } from 'three';
import { FULL_TURN, clamp } from '@core/math';
import type { MaterialFinish } from '@core/scene/materials';
import type { PartId } from '../../../ids';
import type { FinishName } from '../../finishes';
import { partMaterial } from '../context';
import type { PartContext } from '../context';
import { hideWhenFar } from './droplets';

const RINGS = 9;
const SIDES = 8;
const BLOB_VERTICES = RINGS * SIDES;
const BLOB_INDICES = (RINGS - 1) * SIDES * 6;
const AXES = 3;

const RING = Array.from({ length: RINGS }, (_, ring) => {
  const angle = (Math.PI * ring) / (RINGS - 1);
  return { along: -Math.cos(angle), width: Math.sin(angle) };
});
const SIDE = Array.from({ length: SIDES }, (_, side) => {
  const angle = (FULL_TURN * side) / SIDES;
  return { across: Math.cos(angle), deep: Math.sin(angle) };
});

const tangent = new Vector3();

function blobIndices(capacity: number): BufferAttribute {
  const indices = new Uint16Array(capacity * BLOB_INDICES);
  let at = 0;
  for (let blob = 0; blob < capacity; blob += 1) {
    const vertex = (ring: number, side: number) =>
      blob * BLOB_VERTICES + ring * SIDES + (side % SIDES);
    for (let ring = 0; ring < RINGS - 1; ring += 1) {
      for (let side = 0; side < SIDES; side += 1) {
        const [a, b] = [vertex(ring, side), vertex(ring, side + 1)];
        const [c, d] = [vertex(ring + 1, side + 1), vertex(ring + 1, side)];
        indices.set([a, b, d, b, c, d], at);
        at += 6;
      }
    }
  }
  return new BufferAttribute(indices, 1);
}

function dynamicAttribute(capacity: number): BufferAttribute {
  const attribute = new BufferAttribute(new Float32Array(capacity * BLOB_VERTICES * AXES), AXES);
  return attribute.setUsage(DynamicDrawUsage);
}

export class PathBlobs {
  readonly mesh: Mesh;
  private readonly path: Curve<Vector3>;
  private readonly pathLength: number;
  private readonly capacity: number;
  private readonly positions: BufferAttribute;
  private readonly normals: BufferAttribute;
  private readonly centres = RING.map(() => new Vector3());
  private count = 0;
  private shown = true;

  constructor(
    context: PartContext,
    part: PartId,
    finish: FinishName | MaterialFinish,
    capacity: number,
    path: Curve<Vector3>,
  ) {
    this.path = path;
    this.pathLength = path.getLength();
    this.capacity = capacity;
    this.positions = dynamicAttribute(capacity);
    this.normals = dynamicAttribute(capacity);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('normal', this.normals);
    geometry.setIndex(blobIndices(capacity));
    geometry.setDrawRange(0, 0);
    this.mesh = new Mesh(context.tracker.track(geometry), partMaterial(context, part, finish));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    hideWhenFar(this.mesh, this);
  }

  setShown(shown: boolean): void {
    this.shown = shown;
    this.mesh.visible = shown && this.count > 0;
  }

  begin(): this {
    this.count = 0;
    return this;
  }

  add(from: number, to: number, radius: number): this {
    if (this.count >= this.capacity) return this;
    const middle = (from + to) / 2;
    const half = (to - from) / 2;
    this.centres.forEach((centre, ring) => {
      const along = middle + RING[ring].along * half;
      this.path.getPointAt(clamp(along / this.pathLength, 0, 1), centre);
    });
    RING.forEach((ring, index) => this.writeRing(index, ring.width * radius, half, radius));
    this.count += 1;
    return this;
  }

  end(): void {
    this.mesh.geometry.setDrawRange(0, this.count * BLOB_INDICES);
    this.mesh.visible = this.shown && this.count > 0;
    this.positions.needsUpdate = true;
    this.normals.needsUpdate = true;
  }

  private writeRing(index: number, width: number, half: number, radius: number): void {
    const centre = this.centres[index];
    const before = this.centres[Math.max(index - 1, 0)];
    const after = this.centres[Math.min(index + 1, RINGS - 1)];
    tangent.subVectors(after, before).normalize();
    const lean = Math.hypot(RING[index].along * radius, RING[index].width * half);
    const forward = (RING[index].along * radius) / lean;
    const outward = (RING[index].width * half) / lean;
    const first = (this.count * RINGS + index) * SIDES;
    SIDE.forEach(({ across, deep }, side) => {
      const x = -tangent.y * across;
      const y = tangent.x * across;
      this.positions.setXYZ(
        first + side,
        centre.x + x * width,
        centre.y + y * width,
        centre.z + deep * width,
      );
      this.normals.setXYZ(
        first + side,
        tangent.x * forward + x * outward,
        tangent.y * forward + y * outward,
        deep * outward,
      );
    });
  }
}
