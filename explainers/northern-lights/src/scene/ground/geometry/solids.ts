import { BufferAttribute, BufferGeometry, Color, Matrix4, SRGBColorSpace, Vector3 } from 'three';
import { FULL_TURN } from '@core/math';
import type { Skin } from '../finishes';

export type Point = readonly [x: number, y: number, z: number];
type Ring = readonly Point[];

const AXES = 3;
const TONE_CHANNELS = 4;
const WHITE = 255;
const STEEP = 0.9;
const [A, B, C] = [new Vector3(), new Vector3(), new Vector3()];

export class Solids {
  private readonly places: number[] = [];
  private readonly normals: number[] = [];
  private readonly tones: number[] = [];
  private readonly index: number[] = [];
  private readonly place = new Matrix4();

  from(place: Matrix4): this {
    this.place.copy(place);
    return this;
  }

  vertex(at: Point, normal: Point, { tone, kind }: Skin, painted?: Point): number {
    this.places.push(
      ...A.set(...at)
        .applyMatrix4(this.place)
        .toArray(),
    );
    this.normals.push(
      ...A.set(...normal)
        .transformDirection(this.place)
        .toArray(),
    );
    const { r, g, b } = new Color(tone).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
    this.tones.push(...(painted ?? [r, g, b]).map((part) => part * WHITE), kind);
    return this.places.length / AXES - 1;
  }

  face(corners: readonly Point[], skin: Skin, painted?: readonly Point[]): this {
    A.set(...corners[0]);
    B.set(...corners[1]).sub(A);
    C.set(...corners[2]).sub(A);
    const { x, y, z } = B.cross(C).normalize();
    const all = corners.map((corner, at) => this.vertex(corner, [x, y, z], skin, painted?.[at]));
    for (let next = 2; next < all.length; next += 1) {
      this.index.push(all[0], all[next - 1], all[next]);
    }
    return this;
  }

  box([x, y, z]: Point, [width, height, depth]: Point, skin: Skin, top: Skin = skin): this {
    const corner = (a: number, b: number, c: number): Point => [
      x + (a * width) / 2,
      y + b * height,
      z + (c * depth) / 2,
    ];
    const side = (a: number, c: number, e: number, g: number) =>
      this.face([corner(a, 0, c), corner(e, 0, g), corner(e, 1, g), corner(a, 1, c)], skin);
    side(-1, 1, 1, 1);
    side(1, 1, 1, -1);
    side(1, -1, -1, -1);
    side(-1, -1, -1, 1);
    this.face([corner(-1, 1, 1), corner(1, 1, 1), corner(1, 1, -1), corner(-1, 1, -1)], top);
    return this.face(
      [corner(-1, 0, -1), corner(1, 0, -1), corner(1, 0, 1), corner(-1, 0, 1)],
      skin,
    );
  }

  loft(rings: readonly Ring[], skin: Skin | ((point: Point) => Skin)): this {
    const across = rings[0].length;
    const start = this.places.length / AXES;
    rings.forEach((ring, row) =>
      ring.forEach((point, column) => {
        const over = rings[Math.min(row + 1, rings.length - 1)][column];
        const under = rings[Math.max(row - 1, 0)][column];
        B.set(...ring[(column + 1) % across]).sub(A.set(...ring[(column + across - 1) % across]));
        C.set(...over).sub(A.set(...under));
        const { x, y, z } = B.cross(C).normalize();
        this.vertex(point, [x, y, z], typeof skin === 'function' ? skin(point) : skin);
      }),
    );
    for (let row = 1; row < rings.length; row += 1) {
      for (let column = 0; column < across; column += 1) {
        const next = (column + 1) % across;
        const [low, high] = [start + (row - 1) * across, start + row * across];
        this.index.push(low + column, low + next, high + column);
        this.index.push(high + column, low + next, high + next);
      }
    }
    return this;
  }

  rod(from: Point, to: Point, radius: number, skin: Skin, end = radius, sides = 6): this {
    const along = new Vector3(...to).sub(A.set(...from)).normalize();
    const side = Math.abs(along.y) > STEEP ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const across = new Vector3().crossVectors(along, side).normalize();
    const over = new Vector3().crossVectors(along, across);
    const ring = (at: Point, size: number): Ring =>
      Array.from({ length: sides }, (_, step) => {
        const turn = (FULL_TURN * step) / sides;
        const place = new Vector3(...at)
          .addScaledVector(across, Math.cos(turn) * size)
          .addScaledVector(over, Math.sin(turn) * size);
        return [place.x, place.y, place.z];
      });
    const [first, last] = [ring(from, radius), ring(to, end)];
    return this.loft([first, last], skin).face(first, skin).face(last.toReversed(), skin);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.places), AXES));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), AXES));
    geometry.setAttribute(
      'aTone',
      new BufferAttribute(new Uint8Array(this.tones), TONE_CHANNELS, true),
    );
    geometry.setIndex(this.index);
    return geometry;
  }
}
