import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { FULL_TURN } from '@core/math';
import type { Random } from '@core/random';
import type { ScenePoint } from '../../model/frame';
import type { Bin, Look } from './bin';
import { lathe } from './shapes';
import type { Profile } from './shapes';

const ATLAS = 4;
const ATLAS_INSET = 0.0015;

export interface Barrel {
  readonly from: number;
  readonly to: number;
  readonly radius: number;
  readonly endRadius?: number;
}

export interface PlateGrid {
  readonly around: number;
  readonly along: number;
  readonly segments: number;
  readonly tilt: number;
  readonly spread: number;
  readonly cells: readonly number[];
}

export function onDrum(radius: number, angle: number, along: number): ScenePoint {
  return [radius * Math.cos(angle), along, radius * Math.sin(angle)];
}

export function atlasCell(cell: number): readonly [u: number, v: number] {
  return [(cell % ATLAS) / ATLAS, 1 - (Math.floor(cell / ATLAS) + 1) / ATLAS];
}

interface Plate {
  readonly angles: readonly [number, number];
  readonly along: readonly [number, number];
  readonly radii: readonly [number, number];
  readonly segments: number;
  readonly lean: readonly [number, number];
  readonly cell: number;
}

function plate({ angles, along, radii, segments, lean, cell }: Plate): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const slope = (radii[0] - radii[1]) / (along[1] - along[0]);
  const [u0, v0] = atlasCell(cell);
  const size = 1 / ATLAS - ATLAS_INSET * 2;
  const face = new Vector3();
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const angle = angles[0] + (angles[1] - angles[0]) * t;
    face.set(Math.cos(angle + lean[0]), slope + lean[1], Math.sin(angle + lean[0])).normalize();
    for (const end of [0, 1] as const) {
      position.push(...onDrum(radii[end], angle, along[end]));
      normal.push(face.x, face.y, face.z);
      uv.push(u0 + ATLAS_INSET + size * t, v0 + ATLAS_INSET + size * end);
    }
    if (i === segments) break;
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

export function platedDrum(
  bin: Bin,
  look: Look,
  random: Random,
  barrel: Barrel,
  grid: PlateGrid,
): void {
  const { from, to, radius, endRadius = radius } = barrel;
  const { around, along, segments, tilt, spread, cells } = grid;
  const swing = (reach: number): number => (random() * 2 - 1) * reach;
  const mix = (t: number, a: number, b: number): number => a + (b - a) * t;
  for (let row = 0; row < along; row += 1) {
    const t0 = row / along;
    const t1 = (row + 1) / along;
    for (let column = 0; column < around; column += 1) {
      const geometry = plate({
        angles: [(column / around) * FULL_TURN, ((column + 1) / around) * FULL_TURN],
        along: [mix(t0, from, to), mix(t1, from, to)],
        radii: [mix(t0, radius, endRadius), mix(t1, radius, endRadius)],
        segments,
        lean: [swing(tilt), swing(tilt)],
        cell: cells[Math.floor(random() * cells.length)],
      });
      bin.add(geometry, look, { shade: 1 + swing(spread) });
      geometry.dispose();
    }
  }
}

export function wrappedLathe(profile: Profile, segments: number, tile: number): BufferGeometry {
  const geometry = lathe(profile, segments);
  const uv = geometry.getAttribute('uv');
  const reach = [0];
  for (let i = 1; i < profile.length; i += 1)
    reach.push(
      reach[i - 1] +
        Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]),
    );
  const widest = Math.max(...profile.map(([, radius]) => radius));
  const repeat = Math.max(1, Math.round((FULL_TURN * widest) / tile));
  for (let i = 0; i < uv.count; i += 1)
    uv.setXY(i, uv.getX(i) * repeat, reach[i % profile.length] / tile);
  return geometry;
}

export type RadiusAt = (along: number, angle: number) => number;

export interface Skin {
  readonly from: number;
  readonly to: number;
  readonly rows: number;
  readonly columns: number;
  readonly repeat: readonly [number, number];
}

export function shapedDrum(radiusAt: RadiusAt, skin: Skin): BufferGeometry {
  const { from, to, rows, columns, repeat } = skin;
  const position: number[] = [];
  const uv: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const step = 1e-3;
  const across = new Vector3();
  const upward = new Vector3();
  const point = (along: number, angle: number): Vector3 =>
    new Vector3(...onDrum(radiusAt(along, angle), angle, along));
  for (let row = 0; row <= rows; row += 1) {
    const along = from + ((to - from) * row) / rows;
    for (let column = 0; column <= columns; column += 1) {
      const angle = (column / columns) * FULL_TURN;
      const here = point(along, angle);
      position.push(here.x, here.y, here.z);
      upward.copy(point(along + step, angle)).sub(point(along - step, angle));
      across.copy(point(along, angle + step)).sub(point(along, angle - step));
      upward.cross(across).normalize();
      normal.push(upward.x, upward.y, upward.z);
      uv.push((column / columns) * repeat[0], (row / rows) * repeat[1]);
      if (row === rows || column === columns) continue;
      const a = row * (columns + 1) + column;
      const above = a + columns + 1;
      index.push(a, above, a + 1, a + 1, above, above + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}
