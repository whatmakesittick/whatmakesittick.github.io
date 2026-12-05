const AXES = 3;

export class WeightField {
  private readonly positions: Float32Array;
  private readonly weights: Float32Array;
  private readonly candidates: Uint32Array;
  private readonly low: readonly number[];
  private readonly high: readonly number[];

  constructor(positions: Float32Array, weights: Float32Array, marginM: number) {
    this.positions = positions;
    this.weights = weights;
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    weights.forEach((weight, v) => {
      if (weight <= 0) return;
      for (let axis = 0; axis < AXES; axis++) {
        low[axis] = Math.min(low[axis], positions[v * AXES + axis] - marginM);
        high[axis] = Math.max(high[axis], positions[v * AXES + axis] + marginM);
      }
    });
    this.low = low;
    this.high = high;
    const inside: number[] = [];
    for (let v = 0; v < weights.length; v++) {
      if (this.contains(positions[v * AXES], positions[v * AXES + 1], positions[v * AXES + 2])) {
        inside.push(v);
      }
    }
    this.candidates = Uint32Array.from(inside);
  }

  sample(x: number, y: number, z: number): number {
    if (!this.contains(x, y, z)) return 0;
    const p = this.positions;
    let best = -1;
    let bestDistance = Infinity;
    for (const v of this.candidates) {
      const d = (p[v * AXES] - x) ** 2 + (p[v * AXES + 1] - y) ** 2 + (p[v * AXES + 2] - z) ** 2;
      if (d < bestDistance) {
        bestDistance = d;
        best = v;
      }
    }
    return best < 0 ? 0 : this.weights[best];
  }

  sampleAll(positions: Float32Array): Float32Array {
    const out = new Float32Array(positions.length / AXES);
    for (let v = 0; v < out.length; v++) {
      out[v] = this.sample(positions[v * AXES], positions[v * AXES + 1], positions[v * AXES + 2]);
    }
    return out;
  }

  private contains(x: number, y: number, z: number): boolean {
    const { low, high } = this;
    return (
      x >= low[0] && x <= high[0] && y >= low[1] && y <= high[1] && z >= low[2] && z <= high[2]
    );
  }
}
