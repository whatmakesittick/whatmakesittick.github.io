import type { Figure } from '@core/figure';
import { computeNormals } from '@core/figure/normals';
import { AXES } from '../stance/measure';

const PASSES = 3;
const TRIANGLE = 3;

export class ClothSmoother {
  private readonly figure: Figure;
  private readonly weights: Float32Array;
  private readonly start: Uint32Array;
  private readonly neighbours: Uint16Array;
  private readonly scratch: Float32Array;

  constructor(figure: Figure, weights: Float32Array) {
    this.figure = figure;
    this.weights = weights;
    const sets = Array.from({ length: figure.vertexCount }, () => new Set<number>());
    const { indices } = figure;
    for (let i = 0; i < indices.length; i += TRIANGLE) {
      for (let k = 0; k < TRIANGLE; k++) {
        const a = indices[i + k];
        sets[a].add(indices[i + ((k + 1) % TRIANGLE)]);
        sets[a].add(indices[i + ((k + 2) % TRIANGLE)]);
      }
    }
    this.start = new Uint32Array(figure.vertexCount + 1);
    sets.forEach((set, v) => (this.start[v + 1] = this.start[v] + set.size));
    this.neighbours = new Uint16Array(this.start[figure.vertexCount]);
    sets.forEach((set, v) => this.neighbours.set([...set], this.start[v]));
    this.scratch = new Float32Array(figure.vertexCount * AXES);
  }

  apply(): void {
    const { positions, normals, indices } = this.figure;
    for (let pass = 0; pass < PASSES; pass++) this.pass(positions);
    computeNormals(positions, indices, normals);
  }

  private pass(positions: Float32Array): void {
    const { start, neighbours, weights, scratch } = this;
    scratch.set(positions);
    for (let v = 0; v < weights.length; v++) {
      const weight = weights[v];
      if (weight === 0) continue;
      const from = start[v];
      const count = start[v + 1] - from;
      for (let axis = 0; axis < AXES; axis++) {
        let sum = 0;
        for (let i = from; i < from + count; i++) sum += scratch[neighbours[i] * AXES + axis];
        const at = v * AXES + axis;
        positions[at] += weight * (sum / count - positions[at]);
      }
    }
  }
}
