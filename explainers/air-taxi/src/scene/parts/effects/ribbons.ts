import { BufferAttribute, BufferGeometry } from 'three';
import { wingSectionAt } from '../../../model/layout';
import { STREAM, WING_STREAM } from './constants';

const VEC4 = 4;
const SIDES = [-1, 1] as const;
const FULL_TURN = Math.PI * 2;
const SEED = 0x2f6b9a1d;

export type LineValues = readonly [number, number, number, number];

export interface RibbonLines {
  readonly line: readonly LineValues[];
  readonly wing?: readonly LineValues[];
}

export function seededRandom(seed = SEED): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function discLines(linesPerDisc: number, discs = 6): LineValues[] {
  const random = seededRandom();
  const fractions = STREAM.radiusFractions;
  const lines: LineValues[] = [];
  for (let disc = 0; disc < discs; disc += 1) {
    for (let index = 0; index < linesPerDisc; index += 1) {
      const angle = ((index + 0.5 * random()) / linesPerDisc) * FULL_TURN;
      const fraction = fractions[index % fractions.length] * (0.94 + 0.08 * random());
      lines.push([disc, angle, fraction, random()]);
    }
  }
  return lines;
}

export function wingLines(stations: readonly number[] = WING_STREAM.stations): RibbonLines {
  const random = seededRandom(SEED + 1);
  const line: LineValues[] = [];
  const wing: LineValues[] = [];
  stations.forEach((station) =>
    SIDES.forEach((side) => {
      const section = wingSectionAt(station);
      if (!section) return;
      const chord = section.leadingEdge - section.trailingEdge;
      WING_STREAM.offsets.forEach((offset) => {
        line.push([side * station, offset, 0, random()]);
        wing.push([section.leadingEdge, chord, section.y, section.thickness / chord]);
      });
    }),
  );
  return { line, wing };
}

function repeatPerVertex(values: readonly LineValues[], segments: number): Float32Array {
  const perLine = (segments + 1) * 2;
  const array = new Float32Array(values.length * perLine * VEC4);
  values.forEach((value, line) => {
    for (let vertex = 0; vertex < perLine; vertex += 1) {
      array.set(value, (line * perLine + vertex) * VEC4);
    }
  });
  return array;
}

export function ribbonGeometry(lines: RibbonLines, segments: number): BufferGeometry {
  const count = lines.line.length;
  const perLine = (segments + 1) * 2;
  const positions = new Float32Array(count * perLine * 3);
  const indices = new Uint32Array(count * segments * 6);
  for (let line = 0; line < count; line += 1) {
    const first = line * perLine;
    for (let step = 0; step <= segments; step += 1) {
      SIDES.forEach((side, column) => {
        const offset = (first + step * 2 + column) * 3;
        positions[offset] = side;
        positions[offset + 1] = step / segments;
      });
      if (step === segments) continue;
      const at = (line * segments + step) * 6;
      const a = first + step * 2;
      indices.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], at);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aLine', new BufferAttribute(repeatPerVertex(lines.line, segments), VEC4));
  if (lines.wing) {
    geometry.setAttribute(
      'aWing',
      new BufferAttribute(repeatPerVertex(lines.wing, segments), VEC4),
    );
  }
  geometry.setIndex(new BufferAttribute(indices, 1));
  return geometry;
}
