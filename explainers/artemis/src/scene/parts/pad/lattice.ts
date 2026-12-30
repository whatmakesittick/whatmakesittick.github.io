import type { BufferGeometry } from 'three';
import type { Point } from '../../../ids';
import { beam, box, joined, tinted } from '../../geometry/solids';

const SIDES = 4;

export class Works {
  private readonly parts: BufferGeometry[] = [];

  add(geometry: BufferGeometry, color: string): this {
    this.parts.push(tinted(geometry, color));
    return this;
  }

  box(at: Point, size: Point, color: string): this {
    return this.add(box(at, size), color);
  }

  beam(from: Point, to: Point, wide: number, color: string, deep = wide): this {
    return this.add(beam(from, to, wide, deep), color);
  }

  build(): BufferGeometry {
    return joined(this.parts);
  }
}

export interface MastPlan {
  readonly at: Point;
  readonly low: number;
  readonly high: number;
  readonly levels: readonly number[];
  readonly leg: number;
  readonly brace: number;
  readonly color: string;
  readonly braceColor: string;
}

function corner([x, , z]: Point, y: number, half: number, index: number): Point {
  const signX = index === 0 || index === 3 ? -1 : 1;
  const signZ = index < 2 ? -1 : 1;
  return [x + signX * half, y, z + signZ * half];
}

export function lattice(works: Works, plan: MastPlan): void {
  const { at, low, high, levels, leg, brace, color, braceColor } = plan;
  const [first, last] = [levels[0], levels[levels.length - 1]];
  const halfAt = (y: number) => low + ((high - low) * (y - first)) / (last - first);
  levels.slice(1).forEach((top, index) => {
    const bottom = levels[index];
    const [wide, narrow] = [halfAt(bottom), halfAt(top)];
    for (let side = 0; side < SIDES; side += 1) {
      const next = (side + 1) % SIDES;
      const a = corner(at, bottom, wide, side);
      const b = corner(at, bottom, wide, next);
      const c = corner(at, top, narrow, side);
      const d = corner(at, top, narrow, next);
      works.beam(a, c, leg, color);
      works.beam(c, d, brace * 1.25, color);
      works.beam(a, d, brace, braceColor);
      works.beam(b, c, brace, braceColor);
    }
  });
}
