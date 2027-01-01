import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Matrix4,
  Mesh,
  Quaternion,
  ShaderMaterial,
  Shape,
  Vector3,
} from 'three';
import type { IUniform } from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Point } from '../../ids';
import { SOLID_FRAGMENT, SOLID_VERTEX } from './solidShader';

export interface Coat {
  readonly color: string;
  readonly gloss?: number;
  readonly glow?: number;
}

export type Turn = readonly [x: number, y: number, z: number];

const STRAIGHT: Turn = [0, 0, 0];
const CREASE_RAD = 0.62;

interface Skin {
  readonly around: Point;
  readonly closed?: boolean;
}

export class Solid {
  private readonly parts: BufferGeometry[] = [];

  add(geometry: BufferGeometry, coat: Coat, at: Point = [0, 0, 0], turn: Turn = STRAIGHT): this {
    const plain = geometry.index ? geometry.toNonIndexed() : geometry;
    plain.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(...turn)),
        new Vector3(1, 1, 1),
      ),
    );
    plain.deleteAttribute('uv');
    const count = plain.getAttribute('position').count;
    const tone = [...new Color(coat.color).toArray(), (coat.gloss ?? 0) + (coat.glow ? 2 : 0)];
    const tones = Float32Array.from({ length: count * 4 }, (_, at_) => tone[at_ % 4]);
    plain.setAttribute('aCoat', new BufferAttribute(tones, 4));
    this.parts.push(plain);
    return this;
  }

  box(size: Point, at: Point, coat: Coat, turn: Turn = STRAIGHT): this {
    return this.add(new BoxGeometry(...size), coat, at, turn);
  }

  tube(
    [low, high]: readonly [low: number, high: number],
    long: number,
    at: Point,
    coat: Coat,
    { turn = STRAIGHT, sides = 12 }: { turn?: Turn; sides?: number } = {},
  ): this {
    return this.add(new CylinderGeometry(high, low, long, sides, 1), coat, at, turn);
  }

  slab(
    profile: readonly (readonly [z: number, y: number])[],
    wide: number,
    coat: Coat,
    taper: (y: number) => number = () => 1,
  ): this {
    const outline = new Shape();
    profile.forEach(([z, y], index) => (index ? outline.lineTo(z, y) : outline.moveTo(z, y)));
    const geometry = new ExtrudeGeometry(outline, { depth: wide, bevelEnabled: false });
    geometry.translate(0, 0, -wide / 2);
    geometry.rotateY(-Math.PI / 2);
    const places = geometry.getAttribute('position');
    for (let at = 0; at < places.count; at += 1)
      places.setX(at, places.getX(at) * taper(places.getY(at)));
    geometry.computeVertexNormals();
    return this.add(geometry, coat);
  }

  skin(rings: readonly (readonly Point[])[], coat: Coat, { around, closed }: Skin): this {
    const places: number[] = [];
    const face = (a: Point, b: Point, c: Point) => {
      const [low, side, other] = [a, b, c].map((corner) => new Vector3(...corner));
      const normal = side.clone().sub(low).cross(other.clone().sub(low));
      const isOut = normal.dot(low.clone().sub(new Vector3(...around))) > 0;
      (isOut ? [a, b, c] : [a, c, b]).forEach((corner) => places.push(...corner));
    };
    const count = rings[0].length;
    rings.slice(1).forEach((ring, at) => {
      const last = rings[at];
      for (let n = 0; n < (closed ? count : count - 1); n += 1) {
        const next = (n + 1) % count;
        face(last[n], ring[n], last[next]);
        face(last[next], ring[n], ring[next]);
      }
    });
    if (closed)
      [rings[0], rings[rings.length - 1]].forEach((ring) => {
        for (let n = 1; n < count - 1; n += 1) face(ring[0], ring[n], ring[n + 1]);
      });
    const geometry = new BufferGeometry().setAttribute(
      'position',
      new BufferAttribute(new Float32Array(places), 3),
    );
    return this.add(toCreasedNormals(geometry, CREASE_RAD), coat);
  }

  build(): BufferGeometry {
    return mergeGeometries(this.parts);
  }
}

export function solidMesh(
  geometry: BufferGeometry,
  shared: Record<string, IUniform>,
  uniforms: Record<string, IUniform> = {},
): Mesh<BufferGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    vertexShader: SOLID_VERTEX,
    fragmentShader: SOLID_FRAGMENT,
    toneMapped: false,
    uniforms: { ...shared, uGlow: { value: 1 }, ...uniforms },
  });
  return new Mesh(geometry, material);
}
