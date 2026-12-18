import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh } from 'three';
import type { Material } from 'three';
import type { AssemblyState } from '../../../ids';
import { LUMP_SEEDS } from '../../../model/breakthrough';
import { BULGE_M } from '../../../model/constants';
import { CUT, PORTAL } from '../../../model/layout';
import type { PartContext } from '../context';
import { hash, smooth } from './geometry';
import { OPENING } from './pieces';

export type Point2 = readonly [number, number];
export interface Cell {
  index: number;
  points: Point2[];
  centre: Point2;
  release: number;
}

const RIM_STEPS = 72;
const JAG_STEP_M = 0.32;
const JAG_M = 0.2;
const HAIR_INSET_M = 0.05;
const CRACK_OPEN_M = 0.07;
const CRACK_SOURCE_Y = OPENING * 0.45;
const BULGE_SHADING = 5;
const SOIL = [1.2, 1.15, 1.04] as const;
const TIP_LEAD_S = 0.45;
const CRACK_SPREAD = 1.3;
const SPALL_M = 0.06;
const SAG_S = 0.35;
const SILT_TILE_M = 4;
const DEEPEST_BACK_M = 1;
const VERTS_PER_EDGE = 18;
const FRONT = [0, 0, 1] as const;
const BACK = [0, 0, -1] as const;

function clip(polygon: Point2[], a: number, b: number, c: number): Point2[] {
  const out: Point2[] = [];
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length];
    const dp = a * p[0] + b * p[1] - c;
    const dq = a * q[0] + b * q[1] - c;
    if (dp <= 0) out.push(p);
    if (dp * dq < 0) {
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return out;
}

function centreOf(points: readonly Point2[]): Point2 {
  const sum = points.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
  return [sum[0] / points.length, sum[1] / points.length];
}

function onRim(p: Point2): boolean {
  return Math.hypot(p[0], p[1]) > OPENING - 0.06;
}

function jagged(points: readonly Point2[]): Point2[] {
  const out: Point2[] = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    out.push(a);
    if (onRim(a) && onRim(b)) return;
    const flip = a[0] > b[0];
    const [p, q] = flip ? [b, a] : [a, b];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const steps = Math.floor(length / JAG_STEP_M);
    const key = p[0] * 7.31 + p[1] * 3.17 + q[0] * 1.93 + q[1] * 5.71;
    const middle: Point2[] = [];
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      const offset = (hash(key + k) - 0.5) * JAG_M * Math.sin(Math.PI * t) ** 0.5;
      const nx = -(q[1] - p[1]) / length;
      const ny = (q[0] - p[0]) / length;
      middle.push([p[0] + (q[0] - p[0]) * t + nx * offset, p[1] + (q[1] - p[1]) * t + ny * offset]);
    }
    out.push(...(flip ? middle.reverse() : middle));
  });
  return out;
}

export function plugCells(): Cell[] {
  const rim: Point2[] = Array.from({ length: RIM_STEPS }, (_, i) => {
    const angle = (i / RIM_STEPS) * Math.PI * 2;
    return [OPENING * Math.cos(angle), OPENING * Math.sin(angle)];
  });
  return LUMP_SEEDS.map((seed, index) => {
    let polygon = rim;
    LUMP_SEEDS.forEach((other, j) => {
      if (j === index) return;
      const a = other.x - seed.x;
      const b = other.y - seed.y;
      const c = (other.x ** 2 + other.y ** 2 - seed.x ** 2 - seed.y ** 2) / 2;
      polygon = clip(polygon, a, b, c);
    });
    const points = jagged(polygon);
    return { index, points, centre: centreOf(points), release: seed.release - TIP_LEAD_S };
  });
}

interface Piece {
  cell: Cell;
  points: Point2[];
}

function sectionPieces(cells: readonly Cell[]): Piece[] {
  return cells.flatMap((cell) => {
    const left = clip(cell.points, 1, 0, CUT.x);
    const low = clip(clip(cell.points, -1, 0, -CUT.x), 0, 1, CUT.floorY);
    return [left, low].filter((points) => points.length > 2).map((points) => ({ cell, points }));
  });
}

export interface PlugMesh {
  mesh: Mesh;
  update(state: AssemblyState): void;
}

export function plugMesh(
  context: PartContext,
  material: Material,
  cells: readonly Cell[],
  section: boolean,
): PlugMesh {
  const pieces = (
    section ? sectionPieces(cells) : cells.map((cell) => ({ cell, points: cell.points }))
  ).sort((a, b) => b.cell.release - a.cell.release);
  const total = pieces.reduce((sum, piece) => sum + piece.points.length * VERTS_PER_EDGE, 0);
  const base = new Float32Array(total * 4);
  const kind = new Uint8Array(total);
  const owner = new Uint16Array(total);
  const normal = new Float32Array(total * 3);
  const ends: number[] = [];
  let v = 0;
  const push = (
    p: Point2,
    target: Point2,
    k: number,
    n: readonly [number, number, number],
    cell: number,
  ): void => {
    base[v * 4] = p[0];
    base[v * 4 + 1] = p[1];
    base[v * 4 + 2] = target[0];
    base[v * 4 + 3] = target[1];
    normal.set(n, v * 3);
    kind[v] = k;
    owner[v++] = cell;
  };
  pieces.forEach(({ cell, points }) => {
    const c = centreOf(points);
    const inner = points.map((p): Point2 => {
      const d = Math.hypot(c[0] - p[0], c[1] - p[1]);
      const t = Math.min(0.5, HAIR_INSET_M / Math.max(d, 1e-3));
      return [p[0] + (c[0] - p[0]) * t, p[1] + (c[1] - p[1]) * t];
    });
    points.forEach((o, i) => {
      const j = (i + 1) % points.length;
      const q = points[j];
      const length = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
      const side = [(q[1] - o[1]) / length, -(q[0] - o[0]) / length, 0] as const;
      const id = cell.index;
      const front: [Point2, number][] = [
        [o, 0],
        [q, 0],
        [inner[j], 1],
        [o, 0],
        [inner[j], 1],
        [inner[i], 1],
        [c, 2],
        [inner[i], 1],
        [inner[j], 1],
      ];
      front.forEach(([p, k]) => push(p, c, k, FRONT, id));
      const walls: [Point2, number][] = [
        [o, 4],
        [o, 3],
        [q, 3],
        [o, 4],
        [q, 3],
        [q, 4],
      ];
      walls.forEach(([p, k]) => push(p, c, k, side, id));
      [c, q, o].forEach((p) => push(p, c, 3, BACK, id));
    });
    ends.push(v);
  });
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(total * 3), 3).setUsage(DynamicDrawUsage);
  const color = new BufferAttribute(new Float32Array(total * 3), 3).setUsage(DynamicDrawUsage);
  const normals = new BufferAttribute(normal, 3).setUsage(DynamicDrawUsage);
  const uv = new Float32Array(total * 2);
  for (let i = 0; i < total; i++) {
    uv[i * 2] = base[i * 4] / SILT_TILE_M;
    uv[i * 2 + 1] = base[i * 4 + 1] / SILT_TILE_M;
  }
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normals);
  geometry.setAttribute('color', color);
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.frustumCulled = false;

  let shownBulge = Number.NaN;
  let shownCrack = Number.NaN;
  let shownPieces = Number.NaN;

  function sagging(visible: number, s: number): boolean {
    const last = visible < 0 ? pieces.length - 1 : visible - 1;
    return last >= 0 && s > pieces[last].cell.release - SAG_S;
  }

  function update(state: AssemblyState): void {
    const { plug } = state.run;
    const s = state.phase;
    const visible = pieces.findIndex((piece) => piece.cell.release <= s);
    const count = visible < 0 ? total : visible === 0 ? 0 : ends[visible - 1];
    geometry.setDrawRange(0, count);
    if (count === 0) return;
    const moving = sagging(visible, s);
    const same = plug.bulge === shownBulge && plug.crack === shownCrack && visible === shownPieces;
    if (same && !moving) return;
    shownBulge = moving ? Number.NaN : plug.bulge;
    shownCrack = plug.crack;
    shownPieces = visible;
    shape(count, plug.bulge, plug.crack, s);
  }

  function shape(count: number, bulge: number, crack: number, s: number): void {
    const reach = crack * CRACK_SPREAD * (OPENING + CRACK_SOURCE_Y);
    const tension = bulge / BULGE_M;
    const backZ = -DEEPEST_BACK_M;
    for (let i = 0; i < count; i++) {
      const bx = base[i * 4];
      const by = base[i * 4 + 1];
      const cx = base[i * 4 + 2];
      const cy = base[i * 4 + 3];
      const cell = cells[owner[i]];
      const r = Math.hypot(bx, by);
      const wide = hash(Math.round(bx * 20) * 7.3 + Math.round(by * 20) * 3.1) ** 3;
      const from = Math.hypot(bx, by - CRACK_SOURCE_Y);
      const open = smooth(from - 1, from + 0.2, reach);
      const sag = smooth(cell.release - SAG_S, cell.release, s);
      const toward = Math.hypot(cx - bx, cy - by) || 1;
      const inset = Math.min(toward * 0.3, CRACK_OPEN_M * open * (0.12 + wide) + 0.04 * sag);
      const x = bx + ((cx - bx) / toward) * inset;
      const y = by + ((cy - by) / toward) * inset - 0.1 * sag;
      const dome = Math.max(0, 1 - (r * r) / (OPENING * OPENING));
      const spall =
        (hash(cell.index + 900) * SPALL_M * crack + 0.14 * sag) * (kind[i] !== 3 ? 1 : 0);
      const front = kind[i] !== 3;
      const z = front ? -PORTAL.plugRecess + bulge * dome + spall : backZ;
      position.setXYZ(i, x, y, z);
      if (kind[i] < 3) {
        const slope = (BULGE_SHADING * 2 * bulge) / (OPENING * OPENING);
        const n = Math.hypot(slope * bx, slope * by, 1);
        normals.setXYZ(i, (slope * bx) / n, (slope * by) / n, 1 / n);
      }
      const tone = 0.9 + 0.1 * Math.sin(bx * 0.8 + by * 0.5) * Math.sin(by * 1.1 - bx * 0.6);
      const stretch = 0.12 * tension * smooth(2, 6, r) * hash(Math.round(r * 3));
      const hair = kind[i] === 0 ? Math.max(stretch, 0.3 * open * (0.35 + wide)) : 0;
      const shadow = kind[i] >= 3 ? 0.3 : tone * (1 - hair);
      color.setXYZ(i, shadow * SOIL[0], shadow * SOIL[1], shadow * SOIL[2]);
    }
    position.needsUpdate = normals.needsUpdate = color.needsUpdate = true;
  }

  return { mesh, update };
}
