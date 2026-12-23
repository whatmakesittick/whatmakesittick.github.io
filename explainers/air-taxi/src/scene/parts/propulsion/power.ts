import {
  BoxGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Quaternion,
  TubeGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Material, Mesh } from 'three';
import { meshOf } from '@core/scene/meshes';
import type { Point, Side, StationId } from '../../../ids';
import {
  BATTERY_PACKS,
  STATIONS,
  TAIL_POD,
  TIP_POD,
  WING,
  wingChordY,
} from '../../../model/layout';
import type { PartContext } from '../context';
import { CUTAWAY } from './constants';
import type { Finishes } from './finishes';
import { merge } from './shapes';

export interface CableRoute {
  readonly station: StationId;
  readonly fixed: readonly Point[];
  readonly pod: readonly Point[];
}

const SEGMENTS_PER_METRE = 18;
const MODULE = {
  chord: 0.34,
  height: 0.075,
  gap: 0.012,
  top: 0.008,
  cells: 6,
  groove: 0.007,
} as const;
const LANES = [0.72, 0.68, 0.64, 0.6, 0.56, 0.52] as const;
const ENTRY = { tip: 0.22, tail: 0.15 } as const;
const SIDE_SLOT: Readonly<Record<Side, number>> = { [-1]: 6, 1: 7 };
const PACK_X = BATTERY_PACKS[0].from[0];
const TERMINAL_X = PACK_X - MODULE.chord / 2;

function onWing(x: number, absZ: number, side: Side, lift = 0): Point {
  return [x, wingChordY(absZ) + lift, side * absZ];
}

function packSpan(pack: number): readonly [number, number] {
  const { from, to } = BATTERY_PACKS[pack];
  return [Math.abs(from[2]), Math.abs(to[2])];
}

function stationsOf(side: Side): StationId[] {
  return ([1, 2, 3, 4, 5, 6] as const).filter((id) => STATIONS[id].side === side);
}

export function cableRoutes(side: Side): CableRoute[] {
  const packs = [0, 1].map((i) => packSpan(i));
  return stationsOf(side).flatMap((station, motor) =>
    packs.map(([inner, outer], pack) => {
      const x = LANES[motor * 2 + pack];
      const kind = STATIONS[station].kind;
      if (kind === 'tail') {
        const hinge = TAIL_POD.hinge;
        return {
          station,
          fixed: [
            [TERMINAL_X, wingChordY(inner), side * inner],
            onWing(x, inner - 0.12, side),
            [x - 0.25, 0.6, side * 0.2],
            [-1.6, 0.62, side * 0.17],
            [-2.95, 0.4, side * 0.24],
            [-2.86 + pack * 0.05, 1.0, side * 1.05],
            [-2.56 + pack * 0.05, 1.67, side * 1.94],
            [hinge[0], hinge[1], side * (hinge[2] - ENTRY.tail)],
          ],
          pod: [
            [0, 0, -side * ENTRY.tail],
            [0.12, 0.02 - pack * 0.04, -side * 0.08],
            [TAIL_POD.arm * 0.6, 0.02 - pack * 0.04, 0],
          ],
        };
      }
      if (kind === 'inboard') {
        return {
          station,
          fixed: [
            [TERMINAL_X, wingChordY(outer), side * outer],
            onWing(x, outer + 0.08, side),
            onWing(x + 0.05, 2.12, side, 0.02),
            [0.86, 1.0 - 0.05 + pack * 0.1, side * 2.31],
          ],
          pod: [],
        };
      }
      const hinge = TIP_POD.hinge;
      return {
        station,
        fixed: [
          [TERMINAL_X, wingChordY(outer), side * outer],
          onWing(x, outer + 0.1, side),
          onWing(x, WING.tipZ - 0.45, side),
          [hinge[0] + 0.04 + pack * 0.05, hinge[1], side * (hinge[2] - ENTRY.tip - 0.03)],
          [hinge[0], hinge[1], side * (hinge[2] - ENTRY.tip)],
        ],
        pod: [
          [0, 0, -side * ENTRY.tip],
          [0.25, 0.03 - pack * 0.06, -side * 0.12],
          [TIP_POD.arm * 0.66, 0.03 - pack * 0.06, 0],
        ],
      };
    }),
  );
}

function tube(
  points: readonly Point[],
  station: number,
  arcFrom: number,
): [BufferGeometry, number] {
  const curve = new CatmullRomCurve3(
    points.map((p) => new Vector3(...p)),
    false,
    'centripetal',
  );
  const length = curve.getLength();
  const segments = Math.max(4, Math.round(length * SEGMENTS_PER_METRE));
  const geometry = new TubeGeometry(curve, segments, CUTAWAY.cableRadius, CUTAWAY.cableSegments);
  const uv = geometry.getAttribute('uv');
  const arc: number[] = [];
  for (let i = 0; i < uv.count; i += 1) arc.push(arcFrom + uv.getX(i) * length);
  geometry.setAttribute('aArc', new Float32BufferAttribute(arc, 1));
  geometry.setAttribute(
    'aStation',
    new Float32BufferAttribute(new Array<number>(uv.count).fill(station), 1),
  );
  return [geometry, length];
}

export interface PowerLines {
  readonly fixed: Mesh;
  readonly pods: ReadonlyMap<StationId, Mesh>;
}

export function buildPowerLines(context: PartContext, material: Material): PowerLines {
  const fixed: BufferGeometry[] = [];
  const pods = new Map<StationId, BufferGeometry[]>();
  ([-1, 1] as const).forEach((side) =>
    cableRoutes(side).forEach((route) => {
      const slot = route.station - 1;
      const [wire, length] = tube(route.fixed, slot, 0);
      fixed.push(wire);
      if (route.pod.length === 0) return;
      const list = pods.get(route.station) ?? [];
      list.push(tube(route.pod, slot, length)[0]);
      pods.set(route.station, list);
    }),
  );
  const podMeshes = new Map<StationId, Mesh>();
  pods.forEach((list, station) => podMeshes.set(station, meshOf(context, merge(list), material)));
  return {
    fixed: meshOf(context, merge(fixed), material),
    pods: podMeshes,
  };
}

function moduleMatrices(): Matrix4[] {
  const matrices: Matrix4[] = [];
  const turn = new Quaternion();
  const axis = new Vector3(1, 0, 0);
  ([-1, 1] as const).forEach((side) =>
    [0, 1].forEach((pack) => {
      const [inner, outer] = packSpan(pack);
      const step = (outer - inner) / CUTAWAY.moduleCount;
      for (let i = 0; i < CUTAWAY.moduleCount; i += 1) {
        const absZ = inner + step * (i + 0.5);
        const slope = Math.atan2(wingChordY(absZ + 0.01) - wingChordY(absZ - 0.01), 0.02);
        turn.setFromAxisAngle(axis, -side * slope);
        matrices.push(
          new Matrix4().compose(
            new Vector3(PACK_X, wingChordY(absZ), side * absZ),
            turn,
            new Vector3(1, 1, (step - MODULE.gap) / step),
          ),
        );
      }
    }),
  );
  return matrices;
}

export function buildPacks(context: PartContext, finishes: Finishes, cables: Material): Group {
  const group = new Group();
  const step = (packSpan(0)[1] - packSpan(0)[0]) / CUTAWAY.moduleCount;
  const cell = MODULE.chord / MODULE.cells;
  const body = merge(
    Array.from({ length: MODULE.cells }, (_, i) =>
      new BoxGeometry(cell - MODULE.groove, MODULE.height, step).translate(
        -MODULE.chord / 2 + cell * (i + 0.5),
        0,
        0,
      ),
    ),
  );
  const top = new BoxGeometry(MODULE.chord * 0.92, MODULE.top, step * 0.9).translate(
    0,
    MODULE.height / 2 + MODULE.top / 2,
    0,
  );
  const bus = new BoxGeometry(0.03, 0.012, step).translate(
    -MODULE.chord * 0.32,
    MODULE.height / 2 + MODULE.top + 0.006,
    0,
  );
  const matrices = moduleMatrices();
  const instanced = (geometry: BufferGeometry, material: Material) => {
    const mesh = new InstancedMesh(context.tracker.track(geometry), material, matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.computeBoundingSphere();
    return mesh;
  };
  const buses = matrices.map((matrix, i) => {
    const strip = bus.clone().applyMatrix4(matrix);
    const count = strip.getAttribute('position').count;
    const slot = SIDE_SLOT[i < matrices.length / 2 ? -1 : 1];
    strip.setAttribute('aArc', new Float32BufferAttribute(new Array<number>(count).fill(0), 1));
    strip.setAttribute(
      'aStation',
      new Float32BufferAttribute(new Array<number>(count).fill(slot), 1),
    );
    return strip;
  });
  bus.dispose();
  group.add(
    instanced(body, finishes.get('module')),
    instanced(top, finishes.get('moduleTop')),
    meshOf(context, merge(buses), cables),
  );
  group.visible = false;
  return group;
}

export function sideSlot(side: Side): number {
  return SIDE_SLOT[side];
}
