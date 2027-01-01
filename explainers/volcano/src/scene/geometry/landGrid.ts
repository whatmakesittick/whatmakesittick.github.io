import { BufferAttribute, BufferGeometry } from 'three';
import { lerp } from '@core/math';
import { BLOCK, CUT_Z } from '../../model';
import { FOCUS, OUTER } from '../constants';
import { COLLAR, COLLAR_LAP } from '../shaders/glsl';

export interface GridPlan {
  readonly fine: number;
  readonly coarse: number;
  readonly rings: number;
}

export interface LandGrid {
  readonly geometry: BufferGeometry;
  readonly northOnly: number;
  readonly block: number;
}

function spaced(from: number, to: number, step: number): number[] {
  const count = Math.max(1, Math.round((to - from) / step));
  return Array.from({ length: count }, (_, index) => lerp(from, to, index / count));
}

function beyond(edge: number, side: 1 | -1, rings: number): number[] {
  return Array.from(
    { length: rings },
    (_, ring) => edge + side * (OUTER ** ((ring + 1) / rings) - 1),
  );
}

function linesAlong(
  [low, high]: readonly [number, number],
  [from, to]: readonly [number, number],
  { fine, coarse, rings }: GridPlan,
  fixed: readonly number[],
): Float32Array {
  const stops = [from, ...fixed, to];
  const focus = stops.slice(1).flatMap((stop, index) => spaced(stops[index], stop, fine));
  return Float32Array.from([
    ...beyond(low, -1, rings).toReversed(),
    ...spaced(low, from, coarse),
    ...focus,
    ...spaced(to, high, coarse),
    high,
    ...beyond(high, 1, rings),
  ]);
}

function isUnderCollar(west: number, east: number, north: number, south: number): boolean {
  return (
    west > COLLAR.west + COLLAR_LAP &&
    east < COLLAR.east - COLLAR_LAP &&
    north > COLLAR.north + COLLAR_LAP &&
    south < COLLAR.south - COLLAR_LAP
  );
}

export function landGrid(plan: GridPlan): LandGrid {
  const { west, east, north, south } = BLOCK;
  const xs = linesAlong([west, east], [FOCUS.west, FOCUS.east], plan, []);
  const zs = linesAlong([north, south], [FOCUS.north, FOCUS.south], plan, [CUT_Z]);
  const places = new Float32Array(xs.length * zs.length * 3);
  zs.forEach((z, row) =>
    xs.forEach((x, column) => places.set([x, 0, z], (row * xs.length + column) * 3)),
  );
  const parts: [north: number[], south: number[], plain: number[]] = [[], [], []];
  for (let row = 0; row + 1 < zs.length; row += 1) {
    for (let column = 0; column + 1 < xs.length; column += 1) {
      if (isUnderCollar(xs[column], xs[column + 1], zs[row], zs[row + 1])) continue;
      const inside =
        xs[column] >= west && xs[column + 1] <= east && zs[row] >= north && zs[row + 1] <= south;
      const at = row * xs.length + column;
      const below = at + xs.length;
      const part = !inside ? 2 : zs[row] < CUT_Z ? 0 : 1;
      parts[part].push(at, below, at + 1, at + 1, below, below + 1);
    }
  }
  const [northPart, southPart, plain] = parts;
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(places, 3));
  geometry.setIndex(
    new BufferAttribute(Uint32Array.from([...northPart, ...southPart, ...plain]), 1),
  );
  return {
    geometry,
    northOnly: northPart.length,
    block: northPart.length + southPart.length,
  };
}

export function collarGrid(step: number): BufferGeometry {
  const { west, east, north, south } = COLLAR;
  const xs = [...spaced(west, east, step), east];
  const zs = [...spaced(north, CUT_Z, step), ...spaced(CUT_Z, south, step), south];
  const places = Float32Array.from(zs.flatMap((z) => xs.flatMap((x) => [x, 1, z])));
  const faces = zs.slice(1).flatMap((_, row) =>
    xs.slice(1).flatMap((_, column) => {
      const at = row * xs.length + column;
      const below = at + xs.length;
      return [at, below, at + 1, at + 1, below, below + 1];
    }),
  );
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(places, 3));
  geometry.setIndex(new BufferAttribute(Uint16Array.from(faces), 1));
  return geometry;
}
