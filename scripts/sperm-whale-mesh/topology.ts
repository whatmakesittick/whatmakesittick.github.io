import type { MeshFrames } from './bodyFrame.ts';

const AXES = 3;

export function neighbours(count: number, indices: Uint32Array): number[][] {
  const sets = Array.from({ length: count }, () => new Set<number>());
  for (let t = 0; t < indices.length; t += AXES) {
    const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]];
    sets[a].add(b).add(c);
    sets[b].add(a).add(c);
    sets[c].add(a).add(b);
  }
  return sets.map((set) => [...set]);
}

export function components(
  links: readonly (readonly number[])[],
  joined: (a: number, b: number) => boolean,
): Int32Array {
  const label = new Int32Array(links.length).fill(-1);
  let next = 0;
  for (let start = 0; start < links.length; start++) {
    if (label[start] >= 0) continue;
    const stack = [start];
    label[start] = next;
    while (stack.length) {
      const v = stack.pop()!;
      for (const u of links[v]) {
        if (label[u] < 0 && joined(v, u)) {
          label[u] = next;
          stack.push(u);
        }
      }
    }
    next++;
  }
  return label;
}

export function members(label: Int32Array): number[][] {
  const groups: number[][] = [];
  label.forEach((group, v) => (groups[group] ??= []).push(v));
  return groups;
}

class MinQueue {
  private readonly keys: number[] = [];
  private readonly items: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(key: number, item: number): void {
    this.keys.push(key);
    this.items.push(item);
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.keys[parent] <= this.keys[i]) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): [number, number] {
    const top: [number, number] = [this.keys[0], this.items[0]];
    const lastKey = this.keys.pop()!;
    const lastItem = this.items.pop()!;
    if (this.items.length) {
      this.keys[0] = lastKey;
      this.items[0] = lastItem;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let least = i;
        if (left < this.items.length && this.keys[left] < this.keys[least]) least = left;
        if (right < this.items.length && this.keys[right] < this.keys[least]) least = right;
        if (least === i) break;
        this.swap(i, least);
        i = least;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    [this.keys[a], this.keys[b]] = [this.keys[b], this.keys[a]];
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
  }
}

export function spreadLabels(
  positions: Float32Array,
  links: readonly (readonly number[])[],
  seeds: Int32Array,
): Int32Array {
  const label = Int32Array.from(seeds);
  const distance = new Float64Array(links.length).fill(Infinity);
  const queue = new MinQueue();
  seeds.forEach((seed, v) => {
    if (seed < 0) return;
    distance[v] = 0;
    queue.push(0, v);
  });
  while (queue.size) {
    const [reach, v] = queue.pop();
    if (reach > distance[v]) continue;
    for (const u of links[v]) {
      const step = Math.hypot(
        positions[u * AXES] - positions[v * AXES],
        positions[u * AXES + 1] - positions[v * AXES + 1],
        positions[u * AXES + 2] - positions[v * AXES + 2],
      );
      if (reach + step < distance[u]) {
        distance[u] = reach + step;
        label[u] = label[v];
        queue.push(distance[u], u);
      }
    }
  }
  return label;
}

export function smoothField(
  field: Float32Array,
  links: readonly (readonly number[])[],
  passes: number,
): Float32Array {
  let current = field;
  for (let pass = 0; pass < passes; pass++) {
    const next = new Float32Array(current.length);
    for (let v = 0; v < current.length; v++) {
      let sum = current[v];
      for (const u of links[v]) sum += current[u];
      next[v] = sum / (links[v].length + 1);
    }
    current = next;
  }
  return current;
}

export function compactOrder(indices: Uint32Array): { order: number[]; indices: Uint32Array } {
  const remap = new Map<number, number>();
  const order: number[] = [];
  const out = new Uint32Array(indices.length);
  indices.forEach((vertex, i) => {
    let mapped = remap.get(vertex);
    if (mapped === undefined) {
      mapped = order.length;
      remap.set(vertex, mapped);
      order.push(vertex);
    }
    out[i] = mapped;
  });
  return { order, indices: out };
}

export function pickFrames(
  frames: readonly Float32Array[],
  order: readonly number[],
): Float32Array[] {
  return frames.map((frame) => {
    const out = new Float32Array(order.length * AXES);
    order.forEach((source, v) =>
      out.set(frame.subarray(source * AXES, source * AXES + AXES), v * AXES),
    );
    return out;
  });
}

export function subMesh(mesh: MeshFrames, id: string, triangles: Uint32Array): MeshFrames {
  const { order, indices } = compactOrder(triangles);
  return { id, indices, frames: pickFrames(mesh.frames, order) };
}

export function trianglesWhere(
  indices: Uint32Array,
  keep: (a: number, b: number, c: number) => boolean,
): Uint32Array {
  const kept: number[] = [];
  for (let t = 0; t < indices.length; t += AXES) {
    if (keep(indices[t], indices[t + 1], indices[t + 2]))
      kept.push(indices[t], indices[t + 1], indices[t + 2]);
  }
  return Uint32Array.from(kept);
}
