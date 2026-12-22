import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  SRGBColorSpace,
} from 'three';
import type { InstancedMesh, Material } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { registered, meshOf } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { TOWER } from '../../../model/layout';
import { Batch, instancedOf, merged, namedGroup } from '../context';
import type { MaterialGroup, PartContext } from '../context';
import { FINISH, GHOSTS, paint } from './finishes';
import { Members, barMatrix, unitBox, unitTube } from './members';
import type { Vec } from './members';

type Face = readonly [nx: number, nz: number];
type Zone = readonly [face: number, from: number, to: number, first: number, last: number];

export interface Swap {
  readonly mesh: Mesh;
  readonly solid: Material;
  readonly ghost: Material;
}

export interface Shared {
  readonly mesh: InstancedMesh;
  readonly core: number;
  readonly finish: MaterialFinish;
}

const MODULE = TOWER.height / TOWER.modules;
const HALF = TOWER.width / 2;
const C = 5.3;
const FRONT = TOWER.frontX - TOWER.centre[0];
const ROOF_BASE = TOWER.height - TOWER.roof;
const ROOF_TOP = TOWER.height - 0.4;
const SIZE = { column: 1.2, brace: 0.5, plan: 0.34, girt: 0.5, flight: 0.2, deck: 0.15 } as const;
const PLATE = { half: 0.6, thick: 0.06, base: 1.1 } as const;
const STAIR = { low: -1, high: -4.2, landing: 0.8, outer: -4.4, split: -3.25, inner: -2.1 };
const PANEL = { thick: 0.12, gap: 0.08, columns: 3 } as const;
const FACES: readonly Face[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const CLADDING: readonly Zone[] = [
  [1, 13, 22, 0, 3],
  [2, 15, 22, 0, 2],
  [3, 15, 22, 0, 2],
  [2, 20, 22, 2, 3],
];
const RAIL = { z: [4, 4.6], depth: [-0.1, 0.4] } as const;
const CROWN = { x: 7.8, min: [6.1, 139.4, -2.4], max: [9.4, 142.2, 2.4], sheave: 0.55 } as const;
export const ROPE = { x: CROWN.x, top: 138.8, strands: 6, pitch: 0.55, radius: 0.08 } as const;
const QD = { y: TOWER.quickDisconnectHeight, z: [-6.6, -7.9], x: [6.4, -9.6], panels: 8 } as const;
const LIGHT = { color: '#ff2a1a', size: 3, lift: 0.25 } as const;
const FAR_CANVAS = { width: 32, height: 512, paint: '#a4a6a3', line: '#53575b', clad: '#1d1f22' };
const RING_EVERY = 4;
const JITTER = { lattice: 0.12, cladding: 0.25 } as const;
const PLAN_EVERY = 2;
const PLAN_DROP = 0.6;
const PIPES = {
  xs: [1, 1.9, 2.8],
  z: -4.5,
  sizes: [0.6, 0.6, 0.42],
  top: TOWER.quickDisconnectHeight - 1.6,
} as const;
const YIELD_EVERY = 4;
const SKIP = { a: 5, b: 3, every: 9, hit: 4 } as const;

function onFace([nx, nz]: Face, across: number, y: number, depth: number): Vec {
  return [nx * depth + Math.abs(nz) * across, y, nz * depth + Math.abs(nx) * across];
}

function moduleFrame(tubes: Members, boxes: Members, k: number): void {
  const [y0, y1] = [k * MODULE, (k + 1) * MODULE];
  const mid = (y0 + y1) / 2;
  FACES.forEach((face) => {
    tubes.bar(onFace(face, -C, y0, C), onFace(face, C, y1, C), SIZE.brace);
    tubes.bar(onFace(face, C, y0, C), onFace(face, -C, y1, C), SIZE.brace);
    boxes.bar(onFace(face, -C, y1, C), onFace(face, C, y1, C), SIZE.girt);
    const [nx, nz] = face;
    const [px, , pz] = onFace(face, 0, mid, C);
    const hx = Math.abs(nx) * PLATE.thick + Math.abs(nz) * PLATE.half;
    const hz = Math.abs(nz) * PLATE.thick + Math.abs(nx) * PLATE.half;
    boxes.slab([px - hx, mid - PLATE.half, pz - hz], [px + hx, mid + PLATE.half, pz + hz]);
  });
  if (k % PLAN_EVERY === 1) {
    const y = y1 - PLAN_DROP;
    tubes.bar([-C, y, -C], [C, y, C], SIZE.plan);
    tubes.bar([C, y, -C], [-C, y, C], SIZE.plan);
  }
}

function moduleDecks(boxes: Members, k: number): void {
  const [y0, y1] = [k * MODULE, (k + 1) * MODULE];
  const half = y0 + MODULE / 2;
  const { low, high, landing, outer, split, inner } = STAIR;
  boxes.bar([low, y0, (outer + split) / 2], [high, half, (outer + split) / 2], SIZE.flight, 1.1);
  boxes.bar([high, half, (split + inner) / 2], [low, y1, (split + inner) / 2], SIZE.flight, 1.1);
  boxes.slab([high - landing, half - SIZE.flight, outer], [high, half, inner]);
  boxes.slab([low, y1 - SIZE.flight, outer], [low + landing, y1, inner]);
  const deck = (a: Vec, b: Vec) => boxes.slab(a, b);
  const edge = C - 0.3;
  deck([edge - 1.2, y1 - SIZE.deck, 0.7 - C], [edge, y1, C - 0.7]);
  if (k % RING_EVERY !== RING_EVERY - 1) return;
  deck([-edge, y1 - SIZE.deck, 0.7 - C], [1.2 - edge, y1, C - 0.7]);
  deck([1.6 - C, y1 - SIZE.deck, edge - 1.2], [C - 1.9, y1, edge]);
}

function railsAndPlates(boxes: Members, bright: Members): void {
  [-1, 1].forEach((side) => {
    const [z0, z1] = RAIL.z.map((z) => side * z);
    bright.slab([FRONT + RAIL.depth[0], 0.4, z0], [FRONT + RAIL.depth[1], ROOF_BASE, z1]);
    for (let k = 0; k < TOWER.modules - 1; k += 1) {
      const y = (k + 1) * MODULE;
      boxes.slab([C + 0.25, y - 0.2, z0 - 0.05], [FRONT + RAIL.depth[0], y + 0.2, z1 + 0.05]);
    }
    [-1, 1].forEach((other) => {
      const [x, z] = [side * C, other * C];
      boxes.slab([x - PLATE.base, -0.2, z - PLATE.base], [x + PLATE.base, 0.6, z + PLATE.base]);
    });
  });
}

function quickDisconnect(boxes: Members): void {
  const [x0, x1] = QD.x;
  const [z0, z1] = QD.z;
  const [lo, hi] = [QD.y - 1.2, QD.y + 1.2];
  const chord = 0.3;
  [lo, hi].forEach((y) =>
    [z0, z1].forEach((z) => boxes.slab([x1, y, z - chord / 2], [x0, y + chord, z + chord / 2])),
  );
  const step = (x1 - x0) / QD.panels;
  for (let i = 0; i <= QD.panels; i += 1) {
    const x = x0 + i * step;
    [z0, z1].forEach((z) => {
      boxes.bar([x, lo, z], [x, hi, z], 0.22);
      if (i < QD.panels) boxes.bar([x, i % 2 ? lo : hi, z], [x + step, i % 2 ? hi : lo, z], 0.18);
    });
    boxes.bar([x, hi + chord / 2, z0], [x, hi + chord / 2, z1], 0.2);
  }
  boxes.slab([x1 - 2.4, lo - 0.8, z1 - 0.7], [x1, hi + 0.4, z0 + 0.7]);
  boxes.slab([x0 - 0.4, lo - 1.4, z0 - 0.2], [x0 + 0.4, hi + 1.0, z1 + 0.2]);
  [lo - 1, hi + 0.5].forEach((y) => boxes.slab([C + 0.3, y, -C - 0.3], [x0, y + 0.4, z0]));
}

function claddingPanels(panels: Members): number {
  const width = TOWER.width / PANEL.columns;
  const panel = (face: Face, column: number, y0: number, y1: number, depth: number) => {
    const a0 = -HALF + column * width + PANEL.gap / 2;
    const a1 = a0 + width - PANEL.gap;
    const top = y1 - PANEL.gap / 2;
    panels.slab(
      onFace(face, a0, y0 + PANEL.gap / 2, depth - PANEL.thick / 2),
      onFace(face, a1, top, depth + PANEL.thick / 2),
    );
  };
  CLADDING.forEach(([face, from, to, first, last]) => {
    for (let k = from; k <= to; k += 1) {
      for (let column = first; column < last; column += 1) {
        if ((k * SKIP.a + column * SKIP.b + face) % SKIP.every === SKIP.hit) continue;
        panel(FACES[face], column, k * MODULE, Math.min((k + 1) * MODULE, ROOF_BASE), HALF);
      }
    }
  });
  const core = panels.list.length;
  FACES.forEach((face) => {
    for (let column = 0; column < PANEL.columns; column += 1) {
      panel(face, column, ROOF_BASE, ROOF_TOP, HALF + 0.2);
    }
  });
  panels.slab([-HALF - 0.5, ROOF_TOP, -HALF - 0.5], [HALF + 0.5, TOWER.height, HALF + 0.5]);
  panels.slab(CROWN.min, CROWN.max);
  return core;
}

function crownAndRod(context: PartContext, batch: Batch): void {
  const bright = paint(context, 'tower', FINISH.bright);
  const disc = (x: number, y: number, z: number) =>
    new CylinderGeometry(CROWN.sheave, CROWN.sheave, 0.16, 20)
      .rotateX(Math.PI / 2)
      .translate(x, y, z);
  ropeOffsets().forEach((z) => batch.addWith(bright, disc(CROWN.x, CROWN.min[1], z)));
  PIPES.xs.forEach((x, i) => {
    const pipe = barMatrix([x, 0.6, PIPES.z], [x, PIPES.top, PIPES.z], PIPES.sizes[i]);
    batch.addWith(bright, unitTube(12, false).applyMatrix4(pipe));
  });
  batch.addWith(bright, unitTube(10, false).applyMatrix4(rod(0.7, 0, 0.5)));
  batch.addWith(bright, unitTube(8, false).applyMatrix4(rod(0.18, 0.5, TOWER.rod)));
}

function rod(width: number, from: number, to: number) {
  return barMatrix([0, TOWER.height + from, 0], [0, TOWER.height + to, 0], width);
}

export function ropeOffsets(): number[] {
  return Array.from({ length: ROPE.strands }, (_, i) => (i - (ROPE.strands - 1) / 2) * ROPE.pitch);
}

function ropes(context: PartContext): Mesh {
  const strands = ropeOffsets().map((z) =>
    new CylinderGeometry(ROPE.radius, ROPE.radius, 1, 6, 1, true).translate(ROPE.x, 0.5, z),
  );
  const mesh = meshOf(context, merged(strands), paint(context, 'tower', FINISH.bright));
  mesh.frustumCulled = false;
  return mesh;
}

function obstructionLight(context: PartContext): Points {
  const geometry = context.tracker.track(new BufferGeometry());
  const top = TOWER.height + TOWER.rod + LIGHT.lift;
  geometry.setAttribute('position', new Float32BufferAttribute([0, top, 0], 3));
  const material = new PointsMaterial({
    color: LIGHT.color,
    size: LIGHT.size,
    sizeAttenuation: false,
    fog: false,
  });
  return new Points(geometry, registered(context, 'tower', material));
}

function farTexture(context: PartContext): CanvasTexture {
  const { width, height } = FAR_CANVAS;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const draw = canvas.getContext('2d');
  if (draw) {
    const row = height / TOWER.modules;
    draw.fillStyle = FAR_CANVAS.paint;
    draw.fillRect(0, 0, width, height);
    draw.strokeStyle = FAR_CANVAS.line;
    draw.lineWidth = 2;
    for (let k = 0; k < TOWER.modules; k += 1) {
      draw.strokeRect(0, k * row, width, row);
      draw.beginPath();
      draw.moveTo(0, k * row);
      draw.lineTo(width, (k + 1) * row);
      draw.moveTo(width, k * row);
      draw.lineTo(0, (k + 1) * row);
      draw.stroke();
    }
    draw.fillStyle = FAR_CANVAS.clad;
    draw.fillRect(0, 0, width, row * (TOWER.modules - 15));
  }
  const texture = context.tracker.track(new CanvasTexture(canvas));
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function farBox(context: PartContext, group: MaterialGroup, map: CanvasTexture): Mesh {
  const geometry = new BoxGeometry(TOWER.width, TOWER.height, TOWER.width);
  const material = registered(context, group, new MeshStandardMaterial({ map, roughness: 0.85 }));
  const mesh = meshOf(context, geometry.translate(0, TOWER.height / 2, 0), material);
  mesh.visible = false;
  return mesh;
}

export class Lattice {
  readonly root = namedGroup('towerLattice');
  readonly near = namedGroup('towerNear');
  readonly swaps: Swap[] = [];
  readonly shared: Shared[] = [];
  map!: CanvasTexture;
  far!: Mesh;
  ropes!: Mesh;
  light!: Points;

  *build(context: PartContext): Steps<this> {
    this.root.position.set(...TOWER.centre);
    const [tubes, boxes, panels, bright] = [
      new Members(),
      new Members(),
      new Members(),
      new Members(),
    ];
    [-1, 1].forEach((x) =>
      [-1, 1].forEach((z) => tubes.bar([x * C, 0.6, z * C], [x * C, ROOF_TOP, z * C], SIZE.column)),
    );
    for (let k = 0; k < TOWER.modules; k += 1) {
      moduleFrame(tubes, boxes, k);
      if (k % YIELD_EVERY === 0) yield;
    }
    const core = boxes.list.length;
    for (let k = 0; k < TOWER.modules - 1; k += 1) moduleDecks(boxes, k);
    railsAndPlates(boxes, bright);
    quickDisconnect(boxes);
    const cladCore = claddingPanels(panels);
    yield;
    const share = (
      members: Members,
      unit: BufferGeometry,
      finish: MaterialFinish,
      count: number,
    ) => {
      const jitter = finish === FINISH.cladding ? JITTER.cladding : JITTER.lattice;
      const mesh = members.instanced(context, unit, paint(context, 'tower', finish), jitter);
      this.near.add(mesh);
      this.shared.push({ mesh, core: count, finish });
    };
    share(tubes, unitTube(), FINISH.column, tubes.list.length);
    share(boxes, unitBox(), FINISH.lattice, core);
    share(panels, unitBox(), FINISH.cladding, cladCore);
    yield;
    const batch = new Batch(context);
    bright.list.forEach((matrix) =>
      batch.addWith(paint(context, 'tower', FINISH.bright), unitBox().applyMatrix4(matrix)),
    );
    crownAndRod(context, batch);
    batch.flush(this.near);
    this.ropes = ropes(context);
    this.near.add(this.ropes);
    this.findGhosts(context);
    this.map = farTexture(context);
    this.far = farBox(context, 'tower', this.map);
    this.light = obstructionLight(context);
    this.root.add(this.near, this.far, this.light);
    return this;
  }

  setRope(bottom: number): void {
    this.ropes.position.y = bottom;
    this.ropes.scale.y = ROPE.top - bottom;
  }

  ghost(on: boolean): void {
    this.swaps.forEach(({ mesh, solid, ghost }) => (mesh.material = on ? ghost : solid));
  }

  private findGhosts(context: PartContext): void {
    const ghosts = new Map<unknown, MaterialFinish>(
      [...GHOSTS].map(([finish, ghost]) => [paint(context, 'tower', finish), ghost]),
    );
    this.near.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const ghost = ghosts.get(object.material);
      if (!ghost) return;
      const solid = object.material as MeshStandardMaterial;
      this.swaps.push({ mesh: object, solid, ghost: paint(context, 'tower', ghost) });
    });
  }
}

export function latticeCopy(
  context: PartContext,
  lattice: Lattice,
  group: MaterialGroup,
): InstancedMesh[] {
  return lattice.shared.map(({ mesh, core, finish }) => {
    const copy = instancedOf(context, mesh.geometry, paint(context, group, finish), core);
    copy.instanceMatrix = mesh.instanceMatrix;
    copy.instanceColor = mesh.instanceColor;
    return copy;
  });
}
