import { BufferAttribute, BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';
import { wingSectionAt } from '../../../model/layout';
import { AIR, WING_AIR } from './constants';

const DISCS = 6;
const PHASE_STEP = 0.382;
const SIDES = [-1, 1] as const;
const NO_WING: LineValues = [0, 0, 0, 0];

export type LineValues = readonly [number, number, number, number];

export interface StreamLine {
  readonly line: LineValues;
  readonly wing: LineValues;
}

export function streamLines(): StreamLine[] {
  const lines: StreamLine[] = [];
  for (let disc = 0; disc < DISCS; disc += 1) {
    for (let index = 0; index < AIR.linesPerDisc; index += 1) {
      const angle = ((index + AIR.angleOffset) / AIR.linesPerDisc) * FULL_TURN;
      const phase = (disc * PHASE_STEP) % 1;
      lines.push({ line: [disc, angle, AIR.radiusFraction, phase], wing: NO_WING });
    }
  }
  WING_AIR.stations.forEach((station, row) => {
    const section = wingSectionAt(station);
    if (!section) return;
    const chord = section.leadingEdge - section.trailingEdge;
    const wing: LineValues = [section.leadingEdge, chord, section.y, section.thickness / chord];
    SIDES.forEach((side) =>
      WING_AIR.offsets.forEach((offset) =>
        lines.push({ line: [side * station, offset, 0, (row * PHASE_STEP) % 1], wing }),
      ),
    );
  });
  return lines;
}

export function ribbonGeometry(lines: readonly StreamLine[], segments: number): BufferGeometry {
  const perLine = (segments + 1) * 2;
  const count = lines.length * perLine;
  const position = new Float32Array(count * 3);
  const line = new Float32Array(count * 4);
  const wing = new Float32Array(count * 4);
  const indices: number[] = [];
  lines.forEach((values, index) => {
    for (let vertex = 0; vertex < perLine; vertex += 1) {
      const at = index * perLine + vertex;
      position[at * 3] = vertex % 2 ? 1 : -1;
      position[at * 3 + 1] = Math.floor(vertex / 2) / segments;
      line.set(values.line, at * 4);
      wing.set(values.wing, at * 4);
      if (vertex % 2 === 0 && vertex < perLine - 2) {
        indices.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('aLine', new BufferAttribute(line, 4));
  geometry.setAttribute('aWing', new BufferAttribute(wing, 4));
  geometry.setIndex(indices);
  return geometry;
}
