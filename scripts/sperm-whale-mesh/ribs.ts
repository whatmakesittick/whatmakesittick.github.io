import { components, members, neighbours } from './topology.ts';

const AXES = 3;
const HEAD_BAND_M = 0.04;
const SHARE_ONE = 255;

export const RIB_CHANNELS = 2;

interface Rib {
  readonly vertices: readonly number[];
  readonly heads: readonly number[];
  readonly frontX: number;
  readonly side: number;
}

function headsOf(positions: Float32Array, vertices: readonly number[]): number[] {
  const top = Math.max(...vertices.map((v) => positions[v * AXES + 1]));
  return vertices.filter((v) => positions[v * AXES + 1] > top - HEAD_BAND_M);
}

function ribsOf(positions: Float32Array, groups: readonly number[][]): Rib[] {
  return groups.map((vertices) => {
    const left = vertices.filter((v) => positions[v * AXES + 2] < 0);
    const right = vertices.filter((v) => positions[v * AXES + 2] >= 0);
    const both = left.length && right.length;
    const heads = both
      ? [...headsOf(positions, left), ...headsOf(positions, right)]
      : headsOf(positions, vertices);
    const frontX = Math.max(...heads.map((v) => positions[v * AXES]));
    const side = both ? 0 : Math.sign(positions[vertices[0] * AXES + 2]);
    return { vertices, heads, frontX, side };
  });
}

function pairNumbers(ribs: readonly Rib[]): number[] {
  const numbers = ribs.map(() => 0);
  const joined = ribs.findIndex((rib) => rib.side === 0);
  if (joined >= 0) numbers[joined] = 1;
  const first = joined >= 0 ? 2 : 1;
  for (const side of [-1, 1]) {
    ribs
      .map((rib, index) => ({ rib, index }))
      .filter(({ rib }) => rib.side === side)
      .sort((a, b) => b.rib.frontX - a.rib.frontX)
      .forEach(({ index }, rank) => (numbers[index] = first + rank));
  }
  return numbers;
}

function straightReach(
  positions: Float32Array,
  vertices: readonly number[],
  heads: readonly number[],
): Map<number, number> {
  const out = new Map<number, number>();
  for (const v of vertices) {
    let nearest = Infinity;
    for (const h of heads) {
      nearest = Math.min(
        nearest,
        Math.hypot(
          positions[v * AXES] - positions[h * AXES],
          positions[v * AXES + 1] - positions[h * AXES + 1],
          positions[v * AXES + 2] - positions[h * AXES + 2],
        ),
      );
    }
    out.set(v, nearest);
  }
  return out;
}

export function ribMarks(positions: Float32Array, indices: Uint32Array): Uint8Array {
  const count = positions.length / AXES;
  const links = neighbours(count, indices);
  const groups = members(components(links, () => true));
  const ribs = ribsOf(positions, groups);
  const numbers = pairNumbers(ribs);
  const marks = new Uint8Array(count * RIB_CHANNELS);
  ribs.forEach((rib, k) => {
    const reach = straightReach(positions, rib.vertices, rib.heads);
    const longest = Math.max(...reach.values());
    for (const v of rib.vertices) {
      marks[v * RIB_CHANNELS] = numbers[k];
      marks[v * RIB_CHANNELS + 1] = Math.round((reach.get(v)! / longest) * SHARE_ONE);
    }
  });
  return marks;
}
