import { BufferAttribute } from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';
import type { CutRange } from '../parts/rocket/opening';
import { cutFace, geometryOf, joined, lathe, tinted } from './solids';
import type { Profile, Ring } from './solids';

const CELL_M = 0.55;
const ARC_ROWS = 12;
const HALF = 0.5;
const PLANE = 2;

export function plain(geometry: BufferGeometry): BufferGeometry {
  const { count } = geometry.getAttribute('position');
  const middle = new Float32Array(count * PLANE).fill(HALF);
  geometry.setAttribute('uv', new BufferAttribute(middle, PLANE));
  return geometry;
}

export function gridded(profile: Profile, { from, to }: CutRange, color: string): BufferGeometry {
  const span = [0, CELL_M] as const;
  const wall = lathe(profile, { from: to, to: from + FULL_TURN, inside: true, map: span });
  const uv = wall.getAttribute('uv');
  const [[, radius]] = profile;
  const round = Math.round((FULL_TURN * radius) / CELL_M);
  for (let at = 0; at < uv.count; at += 1) uv.setX(at, uv.getX(at) * round);
  return tinted(wall, color);
}

export function inset(profile: Profile, thick: number): Profile {
  return profile.map(([along, radius]) => [along, Math.max(0, radius - thick)] as const);
}

export function edges(outer: Profile, inner: Profile, range: CutRange, color: string) {
  return joined([
    plain(tinted(cutFace(outer, inner, range.from, 1), color)),
    plain(tinted(cutFace(outer, inner, range.to, -1), color)),
  ]);
}

export function domeProfile([rim, tip]: readonly [number, number], radius: number): Profile {
  return Array.from({ length: ARC_ROWS + 1 }, (_, row): Ring => {
    const lean = (row / ARC_ROWS) * (Math.PI / 2);
    return [rim + (tip - rim) * Math.sin(lean), radius * Math.cos(lean)];
  });
}

export interface DomePlan {
  readonly rim: number;
  readonly tip: number;
  readonly radius: number;
  readonly thick: number;
  readonly color: string;
  readonly edge: string;
}

export function domeOf(plan: DomePlan, range: CutRange): BufferGeometry {
  const { rim, tip, radius, thick, color, edge } = plan;
  const rising = tip > rim;
  const outer = domeProfile([rim, tip], radius);
  const inner = domeProfile([rim, tip - Math.sign(tip - rim) * thick], radius - thick);
  const sweep = { from: range.to, to: range.from + FULL_TURN };
  const upward = (profile: Profile) => (rising ? profile : [...profile].reverse());
  return joined([
    plain(tinted(lathe(upward(outer), { ...sweep, inside: false }), color)),
    plain(tinted(lathe(upward(inner), { ...sweep, inside: true }), color)),
    edges(upward(outer), upward(inner), range, edge),
  ]);
}

const LIQUID_STEPS = { across: 20, around: 48 } as const;

export function liquidGeometry(
  radius: number,
  [low, high]: readonly [number, number],
  range: CutRange,
) {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const { across, around } = LIQUID_STEPS;
  const plane = (turn: number, facing: 1 | -1) => {
    const [sine, cosine] = [Math.sin(turn), Math.cos(turn)];
    for (let step = 0; step <= across; step += 1) {
      const start = positions.length / 3;
      const away = radius * Math.sin((step / across) * (Math.PI / 2));
      [low, high].forEach((along, role) => {
        positions.push(away * sine, along, away * cosine);
        normals.push(facing * cosine, 0, -facing * sine);
        uvs.push(role, 0);
      });
      if (step === 0) continue;
      const [a, b, c, d] = [start - 2, start - 1, start, start + 1];
      if (facing > 0) index.push(a, b, c, b, d, c);
      else index.push(a, c, b, b, c, d);
    }
  };
  plane(range.from, 1);
  plane(range.to, -1);
  const centre = positions.length / 3;
  const push = (away: number, turn: number) => {
    positions.push(away * Math.sin(turn), high, away * Math.cos(turn));
    normals.push(0, 1, 0);
    uvs.push(2, 0);
  };
  push(0, 0);
  for (let step = 0; step <= around; step += 1) {
    push(radius, range.to + ((range.from + FULL_TURN - range.to) * step) / around);
    if (step > 0) index.push(centre, centre + step, centre + step + 1);
  }
  return geometryOf(positions, normals, uvs, index);
}

export interface GrainPlan {
  readonly casing: number;
  readonly hollow: number;
  readonly spans: readonly (readonly [bottom: number, top: number])[];
}

const GRAIN_STEPS = 144;

export function grainGeometry({ casing, hollow, spans }: GrainPlan, range: CutRange) {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const quad = (
    corners: readonly (readonly [away: number, turn: number, along: number, role: number])[],
    facing: (turn: number) => readonly [number, number],
    inside: number,
  ) => {
    const start = positions.length / 3;
    corners.forEach(([away, turn, along, role]) => {
      positions.push(away * Math.sin(turn), along, away * Math.cos(turn));
      const [x, z] = facing(turn);
      normals.push(x, 0, z);
      uvs.push(role, inside);
    });
    index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  const sweep = range.from + FULL_TURN - range.to;
  spans.forEach(([bottom, top]) => {
    const middle = (bottom + top) / 2;
    for (let step = 0; step < GRAIN_STEPS; step += 1) {
      const from = range.to + (sweep * step) / GRAIN_STEPS;
      const to = range.to + (sweep * (step + 1)) / GRAIN_STEPS;
      const inward = (turn: number) => [-Math.sin(turn), -Math.cos(turn)] as const;
      quad(
        [
          [hollow, to, bottom, 0],
          [hollow, from, bottom, 0],
          [hollow, from, top, 0],
          [hollow, to, top, 0],
        ],
        inward,
        middle,
      );
    }
    (
      [
        [range.from, 1],
        [range.to, -1],
      ] as const
    ).forEach(([turn, facing]) => {
      const aside = (at: number) => [facing * Math.cos(at), -facing * Math.sin(at)] as const;
      const [near, far] = facing > 0 ? [casing, hollow] : [hollow, casing];
      const [nearRole, farRole] = facing > 0 ? [1, 0] : [0, 1];
      quad(
        [
          [near, turn, bottom, nearRole],
          [far, turn, bottom, farRole],
          [far, turn, top, farRole],
          [near, turn, top, nearRole],
        ],
        aside,
        middle,
      );
    });
  });
  return geometryOf(positions, normals, uvs, index);
}
