import { BufferAttribute, BufferGeometry, Color, SRGBColorSpace, Vector3 } from 'three';
import { FULL_TURN } from '@core/math';
import type { Skin } from '../finishes';

export type Point = readonly [x: number, y: number, z: number];
type Ring = readonly Point[];

const AXES = 3;
const TONE_CHANNELS = 4;
const WHITE = 255;
const [A, B, C] = [new Vector3(), new Vector3(), new Vector3()];

interface Place {
  readonly at: Point;
  readonly turn: number;
}

const HOME: Place = { at: [0, 0, 0], turn: 0 };

export class Solids {
  private readonly places: number[] = [];
  private readonly normals: number[] = [];
  private readonly tones: number[] = [];
  private readonly index: number[] = [];
  private place = HOME;

  from(at: Point, turn = 0): this {
    this.place = { at, turn };
    return this;
  }

  private vertex([x, y, z]: Point, [u, v, w]: Point, { tone, kind }: Skin): number {
    const { at, turn } = this.place;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    this.places.push(at[0] + x * cos + z * sin, at[1] + y, at[2] - x * sin + z * cos);
    this.normals.push(u * cos + w * sin, v, -u * sin + w * cos);
    const { r, g, b } = new Color(tone).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
    this.tones.push(r * WHITE, g * WHITE, b * WHITE, kind);
    return this.places.length / AXES - 1;
  }

  face(corners: readonly Point[], skin: Skin): this {
    A.set(...corners[0]);
    B.set(...corners[1]).sub(A);
    C.set(...corners[2]).sub(A);
    const { x, y, z } = B.cross(C).normalize();
    const all = corners.map((corner) => this.vertex(corner, [x, y, z], skin));
    for (let next = 2; next < all.length; next += 1)
      this.index.push(all[0], all[next - 1], all[next]);
    return this;
  }

  box([x, y, z]: Point, [width, height, depth]: Point, skin: Skin, top: Skin = skin): this {
    const [w, d] = [width / 2, depth / 2];
    const corner = (a: number, b: number, c: number): Point => [
      x + a * w,
      y + b * height,
      z + c * d,
    ];
    const side = (a: number, c: number, e: number, g: number) =>
      this.face([corner(a, 0, c), corner(e, 0, g), corner(e, 1, g), corner(a, 1, c)], skin);
    side(-1, 1, 1, 1);
    side(1, 1, 1, -1);
    side(1, -1, -1, -1);
    side(-1, -1, -1, 1);
    this.face([corner(-1, 1, 1), corner(1, 1, 1), corner(1, 1, -1), corner(-1, 1, -1)], top);
    return this;
  }

  loft(rings: readonly Ring[], skin: Skin, closed = true): this {
    const across = rings[0].length;
    const spans = closed ? across : across - 1;
    const start = this.places.length / AXES;
    rings.forEach((ring, row) =>
      ring.forEach((point, column) => {
        const next = closed ? ring[(column + 1) % across] : ring[Math.min(column + 1, across - 1)];
        const last = closed ? ring[(column + across - 1) % across] : ring[Math.max(column - 1, 0)];
        const over = rings[Math.min(row + 1, rings.length - 1)][column];
        const under = rings[Math.max(row - 1, 0)][column];
        B.set(...next).sub(A.set(...last));
        C.set(...over).sub(A.set(...under));
        const { x, y, z } = B.cross(C).normalize();
        this.vertex(point, [x, y, z], skin);
      }),
    );
    for (let row = 1; row < rings.length; row += 1)
      for (let column = 0; column < spans; column += 1) {
        const next = (column + 1) % across;
        const [low, high] = [start + (row - 1) * across, start + row * across];
        this.index.push(low + column, low + next, high + column);
        this.index.push(high + column, low + next, high + next);
      }
    return this;
  }

  turned(
    profile: readonly (readonly [radius: number, y: number])[],
    sides: number,
    skin: Skin,
  ): this {
    for (let step = 1; step < profile.length; step += 1) {
      const rings = [profile[step - 1], profile[step]].map(([radius, y]): Ring =>
        Array.from({ length: sides }, (_, side) => {
          const turn = (-FULL_TURN * side) / sides;
          return [Math.cos(turn) * radius, y, Math.sin(turn) * radius];
        }),
      );
      this.loft(rings, skin);
    }
    return this;
  }

  rod(from: Point, to: Point, radius: number, skin: Skin, end = radius, sides = 5): this {
    const along = new Vector3(...to).sub(A.set(...from)).normalize();
    const side = new Vector3(0, 1, 0);
    if (Math.abs(along.y) > 0.9) side.set(1, 0, 0);
    const across = new Vector3().crossVectors(along, side).normalize();
    const over = new Vector3().crossVectors(along, across);
    const ring = (at: Point, size: number): Ring =>
      Array.from({ length: sides }, (_, step) => {
        const turn = (FULL_TURN * step) / sides;
        const [a, b] = [Math.cos(turn) * size, Math.sin(turn) * size];
        return [
          at[0] + across.x * a + over.x * b,
          at[1] + across.y * a + over.y * b,
          at[2] + across.z * a + over.z * b,
        ];
      });
    return this.loft([ring(from, radius), ring(to, end)], skin);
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
