import { Matrix4 } from 'three';
import type { BufferGeometry, Mesh, Group } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { meshOf } from '@core/scene/meshes';
import type { ArmsReading } from '../../../ids';
import { ARMS, CARRIAGE, armAngle } from '../../../model/layout';
import { merged, namedGroup } from '../context';
import type { MaterialGroup, PartContext } from '../context';
import { FINISH, paint } from './finishes';
import { Members, tinted, unitBox, unitTube } from './members';
import type { Vec } from './members';

export interface ArmGeometry {
  readonly truss: BufferGeometry;
  readonly beam: BufferGeometry;
  readonly sled: BufferGeometry;
  readonly ram: BufferGeometry;
}

const SIDES = [1, -1] as const;
const L = ARMS.length;
const W = ARMS.width / 2;
const ROOT = 2.2;
const TOP = -1;
const BOTTOM = -ARMS.depth;
const CHORD = 0.55;
const MEMBER = { post: 0.4, brace: 0.36, lace: 0.24, inset: 0.2 } as const;
const PANELS = 8;
const SLED_X = -ARMS.hingeX;
const SLED = { half: 1.5, inner: -1.05, outer: -0.15, depth: 0.7, pad: 0.16, lip: 0.06 } as const;
const TONE = { sled: '#43484e', pad: '#0c0d0e', rod: '#d5d8db', head: '#e2a92c' } as const;
export const ARM_TONE = {
  paint: '#ffffff',
  rail: '#3a3e42',
  gusset: '#5a5f68',
  joint: '#6f6f6e',
  beam: '#2c3035',
  frame: '#d8d8d6',
} as const;
const GUSSET = { half: 0.42, height: 0.84, thick: 0.05, sink: 0.02 } as const;
const POCKET = { half: 1.6, floor: -0.9 } as const;
const RAIL_Y = [0.05, 0.12] as const;
const BODY = {
  back: -19.4,
  front: -16.5,
  waist: -4.6,
  upper: -0.6,
  inner: 4.2,
  half: 6.8,
} as const;
const POST = { radius: 0.45, top: 0.3, drum: 1.04, drumTop: 1.1 } as const;
const BLOCK_TOP = 1;

export const CARRIAGE_LOOK = {
  blockTop: BLOCK_TOP,
  centre: [-18, -CARRIAGE.height / 2, 0],
} as const;

function gussets(plates: Members, xs: readonly number[], z: (value: number) => number): void {
  const { half, height, thick, sink } = GUSSET;
  const plane = W - MEMBER.inset;
  xs.forEach((x) =>
    [plane, -plane].forEach((face) => {
      const [z0, z1] = [z(face - thick / 2), z(face + thick / 2)];
      plates.slab([x - half, BOTTOM + CHORD - sink, z0], [x + half, BOTTOM + CHORD + height, z1]);
      plates.slab([x - half, TOP - height, z0], [x + half, TOP - sink, z1]);
    }),
  );
}

function truss(side: number): BufferGeometry {
  const z = (value: number) => side * value;
  const m = new Members();
  const rails = new Members();
  const plates = new Members();
  const joints = new Members();
  const step = (L - ROOT) / PANELS;
  const xs = Array.from({ length: PANELS + 1 }, (_, i) => ROOT + i * step);
  m.slab([ROOT, BOTTOM, z(-W)], [L, BOTTOM + CHORD, z(CHORD - W)]);
  m.slab([ROOT, BOTTOM, z(W - CHORD)], [L, BOTTOM + CHORD, z(W)]);
  m.slab([ROOT, TOP - CHORD, z(W - CHORD)], [L, TOP, z(W)]);
  joints.slab([0, BOTTOM, z(-W)], [ROOT, TOP + 0.1, z(W)]);
  joints.slab([L - 0.4, BOTTOM, z(-W)], [L, TOP, z(W)]);
  m.slab([ROOT, TOP, z(0.02)], [L - 0.4, TOP + 0.08, z(W)]);
  rails.slab([ROOT, RAIL_Y[0], z(W - 0.1)], [L - 0.4, RAIL_Y[1], z(W - 0.02)]);
  rails.slab([ROOT, -0.45, z(W - 0.1)], [L - 0.4, -0.39, z(W - 0.02)]);
  xs.forEach((x, i) => {
    const up = i % 2 === 0;
    [MEMBER.inset - W, W - MEMBER.inset].forEach((face) => {
      m.bar([x, BOTTOM + CHORD, z(face)], [x, TOP, z(face)], MEMBER.post);
      if (i < PANELS) {
        m.bar(
          [x, up ? BOTTOM + CHORD : TOP, z(face)],
          [x + step, up ? TOP : BOTTOM + CHORD, z(face)],
          MEMBER.brace,
        );
      }
    });
    if (i < PANELS)
      m.bar(
        [x, BOTTOM + 0.2, z(up ? -0.9 : 0.9)],
        [x + step, BOTTOM + 0.2, z(up ? 0.9 : -0.9)],
        MEMBER.lace,
      );
    m.bar([x, TOP - 0.2, z(0)], [x, TOP - 0.2, z(W - CHORD)], MEMBER.lace);
    rails.slab([x - 0.04, TOP + 0.08, z(W - 0.1)], [x + 0.04, RAIL_Y[1], z(W - 0.02)]);
  });
  gussets(plates, xs.slice(1, -1), z);
  return merged([
    tinted(m.merge(unitBox()), ARM_TONE.paint),
    tinted(rails.merge(unitBox()), ARM_TONE.rail),
    tinted(plates.merge(unitBox()), ARM_TONE.gusset),
    tinted(joints.merge(unitBox()), ARM_TONE.joint),
  ]);
}

function beam(side: number): BufferGeometry {
  const z = (value: number) => side * value;
  const inner = z(-W);
  const outer = z(ARMS.beamWidth - W);
  return new Members()
    .slab([ROOT, TOP, inner], [SLED_X - POCKET.half, 0, outer])
    .slab([SLED_X + POCKET.half, TOP, inner], [L, 0, outer])
    .slab([SLED_X - POCKET.half, TOP, inner], [SLED_X + POCKET.half, POCKET.floor, outer])
    .slab([L - 2.4, -2.3, inner], [L - 0.4, TOP, z(0.8)])
    .merge(unitBox());
}

function block(a: Vec, b: Vec, tone: string): BufferGeometry {
  return tinted(new Members().slab(a, b).merge(unitBox()), tone);
}

function sled(side: number): BufferGeometry {
  const [x0, x1] = [SLED_X - SLED.half, SLED_X + SLED.half];
  const [z0, z1] = [side * SLED.inner, side * SLED.outer];
  const inset = side * SLED.lip;
  return merged([
    block([x0, -SLED.depth, z0], [x1, -SLED.pad, z1], TONE.sled),
    block([x0 + SLED.lip, -SLED.pad, z0 + inset], [x1 - SLED.lip, 0, z1 - inset], TONE.pad),
  ]);
}

function ram(side: number): BufferGeometry {
  const z = (value: number) => side * value;
  return merged([
    block([L - 1.6, -1.85, z(-W - 0.1)], [L - 1, -1.35, z(0.6)], TONE.rod),
    block([L - 2.1, -2.1, z(-W - 0.3)], [L - 0.5, -1.1, z(-W - 0.08)], TONE.head),
  ]);
}

export function armGeometry(side: number): ArmGeometry {
  return { truss: truss(side), beam: beam(side), sled: sled(side), ram: ram(side) };
}

export function carriageGeometry(): BufferGeometry {
  const { back, front, waist, upper, inner, half } = BODY;
  const bottom = -CARRIAGE.height;
  const boxes = new Members()
    .slab([back, bottom, -half], [front - 0.15, waist, half])
    .slab([back, waist, -inner], [front - 0.15, upper, inner])
    .slab([front - 0.5, bottom, -half - 0.2], [front, bottom + 0.6, half + 0.2])
    .slab([front - 0.5, waist - 0.6, -half - 0.2], [front, waist + 0.2, half + 0.2])
    .slab([front - 0.5, upper - 0.3, -inner - 0.1], [front, upper + 0.2, inner + 0.1])
    .slab([-18.9, upper, -2], [-17.5, BLOCK_TOP, 2]);
  const tubes = new Members();
  SIDES.forEach((side) => {
    const z = (value: number) => side * value;
    boxes.slab([front - 0.5, bottom, z(half - 0.3)], [front, waist, z(half + 0.2)]);
    boxes.slab([front - 0.5, waist, z(inner - 0.4)], [front, upper, z(inner + 0.1)]);
    [0, 1].forEach((h) => {
      const y = bottom + 0.6 + h * (waist - bottom - 1.2);
      boxes.bar([front - 0.2, y, z(half)], [front - 0.2, h ? bottom + 0.6 : waist - 0.6, 0], 0.42);
    });
    [bottom + 0.6, waist - 1].forEach((y) => {
      boxes.slab([-19.9, y, z(5.7)], [-19.3, y + 0.8, z(6.6)]);
      boxes.slab([-20.05, y + 0.2, z(3.8)], [back, y + 1.6, z(4.8)]);
    });
    boxes.slab([-20, 0.05, z(5.6)], [-18, 0.35, z(6.9)]);
    boxes.slab([-19.8, 0.35, z(5.7)], [-19, 1, z(6.9)]);
    const hinge = z(ARMS.hingeZ);
    tubes.bar([ARMS.hingeX, bottom, hinge], [ARMS.hingeX, POST.top, hinge], 2 * POST.radius);
    tubes.bar([ARMS.hingeX, POST.top, hinge], [ARMS.hingeX, POST.drumTop, hinge], POST.drum);
    tubes.bar([-19, 0.65, z(6.4)], [-17.9, 0.65, z(6.4)], 0.6);
  });
  return merged([
    tinted(boxes.merge(unitBox()), ARM_TONE.paint),
    tinted(tubes.merge(unitTube(16, false)), ARM_TONE.joint),
  ]);
}

export class Rig {
  readonly carriage = namedGroup('carriage');
  readonly pivots: Group[] = [];
  private readonly sleds: Mesh[] = [];
  private readonly rams: Mesh[] = [];

  constructor(context: PartContext, carriage: BufferGeometry, arms: readonly ArmGeometry[]) {
    this.carriage.add(meshOf(context, carriage, paint(context, 'carriage', FINISH.carriage)));
    SIDES.forEach((side, index) => {
      const parts = arms[index];
      const pivot = namedGroup(`arm${side}`);
      pivot.position.set(ARMS.hingeX, 0, side * ARMS.hingeZ);
      const piece = (
        geometry: BufferGeometry,
        group: MaterialGroup,
        finish: MaterialFinish = FINISH.beam,
      ) => pivot.add(meshOf(context, geometry, paint(context, group, finish)));
      piece(parts.truss, 'arms', FINISH.arm);
      piece(parts.beam, 'catchBeams');
      piece(parts.sled, 'catchBeams', FINISH.machine);
      piece(parts.ram, 'catchBeams', FINISH.machine);
      const [, , sledMesh, ramMesh] = pivot.children as Mesh[];
      this.sleds.push(sledMesh);
      this.rams.push(ramMesh);
      this.pivots.push(pivot);
      this.carriage.add(pivot);
    });
  }

  pose({ beamTop, open, pusher, sled }: ArmsReading): void {
    this.carriage.position.y = beamTop;
    SIDES.forEach((side, index) => {
      this.pivots[index].rotation.y = -side * armAngle(open);
      this.sleds[index].position.y = -sled;
      this.rams[index].position.z = -side * pusher * ARMS.pusherReach;
    });
  }
}

export function armMatrix(side: number, beamTop: number, angle: number, stretch: number): Matrix4 {
  return new Matrix4()
    .makeTranslation(ARMS.hingeX, beamTop, side * ARMS.hingeZ)
    .multiply(new Matrix4().makeRotationY(-side * angle))
    .multiply(new Matrix4().makeScale(stretch, 1, 1));
}
