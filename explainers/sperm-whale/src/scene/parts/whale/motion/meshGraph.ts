const AXES = 3;
const CORNERS = 3;

export class MeshGraph {
  readonly vertexCount: number;
  private readonly positions: Float32Array;
  private readonly starts: Uint32Array;
  private readonly neighbours: Uint32Array;

  constructor(positions: Float32Array, indices: ArrayLike<number>) {
    this.positions = positions;
    this.vertexCount = positions.length / AXES;
    const counts = new Uint32Array(this.vertexCount + 1);
    for (let t = 0; t < indices.length; t += CORNERS) {
      for (let corner = 0; corner < CORNERS; corner++) counts[indices[t + corner] + 1] += 2;
    }
    for (let v = 0; v < this.vertexCount; v++) counts[v + 1] += counts[v];
    this.starts = counts;
    this.neighbours = new Uint32Array(counts[this.vertexCount]);
    const fill = counts.slice(0, this.vertexCount);
    for (let t = 0; t < indices.length; t += CORNERS) {
      for (let corner = 0; corner < CORNERS; corner++) {
        const a = indices[t + corner];
        this.neighbours[fill[a]++] = indices[t + ((corner + 1) % CORNERS)];
        this.neighbours[fill[a]++] = indices[t + ((corner + 2) % CORNERS)];
      }
    }
  }

  distancesFrom(
    sources: readonly number[],
    allowed?: (vertex: number) => boolean,
    limitM = Infinity,
  ): Float32Array {
    const distance = new Float32Array(this.vertexCount).fill(Infinity);
    const heap = new MinHeap(this.neighbours.length + sources.length);
    sources.forEach((source) => {
      distance[source] = 0;
      heap.push(source, 0);
    });
    while (heap.size > 0) {
      const [vertex, reached] = heap.pop();
      if (reached > limitM) break;
      if (reached > distance[vertex]) continue;
      for (let k = this.starts[vertex]; k < this.starts[vertex + 1]; k++) {
        const next = this.neighbours[k];
        if (allowed && !allowed(next)) continue;
        const candidate = reached + this.edgeLength(vertex, next);
        if (candidate < distance[next]) {
          distance[next] = candidate;
          heap.push(next, candidate);
        }
      }
    }
    return distance;
  }

  nearestVertex(x: number, y: number, z: number, accept?: (vertex: number) => boolean): number {
    let best = -1;
    let bestDistance = Infinity;
    const p = this.positions;
    for (let v = 0; v < this.vertexCount; v++) {
      if (accept && !accept(v)) continue;
      const d = (p[v * AXES] - x) ** 2 + (p[v * AXES + 1] - y) ** 2 + (p[v * AXES + 2] - z) ** 2;
      if (d < bestDistance) {
        bestDistance = d;
        best = v;
      }
    }
    return best;
  }

  private edgeLength(a: number, b: number): number {
    const p = this.positions;
    const dx = p[a * AXES] - p[b * AXES];
    const dy = p[a * AXES + 1] - p[b * AXES + 1];
    const dz = p[a * AXES + 2] - p[b * AXES + 2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
}

class MinHeap {
  size = 0;
  private readonly items: Uint32Array;
  private readonly keys: Float32Array;

  constructor(capacity: number) {
    this.items = new Uint32Array(capacity);
    this.keys = new Float32Array(capacity);
  }

  push(item: number, key: number): void {
    let at = this.size++;
    while (at > 0) {
      const parent = (at - 1) >> 1;
      if (this.keys[parent] <= key) break;
      this.items[at] = this.items[parent];
      this.keys[at] = this.keys[parent];
      at = parent;
    }
    this.items[at] = item;
    this.keys[at] = key;
  }

  pop(): [number, number] {
    const top: [number, number] = [this.items[0], this.keys[0]];
    const item = this.items[--this.size];
    const key = this.keys[this.size];
    let at = 0;
    for (;;) {
      let child = at * 2 + 1;
      if (child >= this.size) break;
      if (child + 1 < this.size && this.keys[child + 1] < this.keys[child]) child++;
      if (this.keys[child] >= key) break;
      this.items[at] = this.items[child];
      this.keys[at] = this.keys[child];
      at = child;
    }
    this.items[at] = item;
    this.keys[at] = key;
    return top;
  }
}
