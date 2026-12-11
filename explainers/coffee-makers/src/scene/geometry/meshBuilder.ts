import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

export type Vec3 = readonly [x: number, y: number, z: number];

const scratch = {
  a: new Vector3(),
  b: new Vector3(),
  c: new Vector3(),
  d: new Vector3(),
  n: new Vector3(),
  diagonal: new Vector3(),
};

export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly alongs: number[] = [];
  private readonly indices: number[] = [];

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  vertex(position: Vec3, normal: Vec3, along = position[1]): number {
    this.positions.push(...position);
    this.normals.push(...normal);
    this.alongs.push(along);
    return this.vertexCount - 1;
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.read(scratch.a, a);
    this.read(scratch.b, b);
    this.read(scratch.c, c);
    this.read(scratch.d, d);
    scratch.n.subVectors(scratch.d, scratch.b);
    const facing = scratch.diagonal.subVectors(scratch.c, scratch.a).cross(scratch.n);
    if (facing.dot(this.normalOf(a)) >= 0) this.indices.push(a, b, c, a, c, d);
    else this.indices.push(a, c, b, a, d, c);
  }

  triangle(a: number, b: number, c: number): void {
    this.read(scratch.a, a);
    this.read(scratch.b, b);
    this.read(scratch.c, c);
    scratch.diagonal.subVectors(scratch.c, scratch.a);
    const facing = scratch.n.subVectors(scratch.b, scratch.a).cross(scratch.diagonal);
    if (facing.dot(this.normalOf(a)) >= 0) this.indices.push(a, b, c);
    else this.indices.push(a, c, b);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('along', new Float32BufferAttribute(this.alongs, 1));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }

  private read(target: Vector3, index: number): Vector3 {
    return target.fromArray(this.positions, index * 3);
  }

  private normalOf(index: number): Vector3 {
    return scratch.b.fromArray(this.normals, index * 3);
  }
}
