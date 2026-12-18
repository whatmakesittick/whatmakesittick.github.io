import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Shape,
  Vector3,
} from 'three';
import type { BufferGeometry, InstancedMesh } from 'three';
import { RIVER_SHAFT, SHAFT } from '../../../model/layout';
import { SURFACE } from '../../../model/route';
import { merged } from '../context';
import { worldZ } from '../frame';

export const SHIP = { x: -78, z: 30, half: 9 } as const;
export const TOWN_CENTRE_Z = worldZ(-SHAFT.length / 2);

const HULL = { length: 110, beam: 18, height: 10, draught: 4, bow: 17 } as const;
const SHIP_COLOURS = {
  hull: '#2f3a44',
  deck: '#5a4b3e',
  hatch: '#7d3a2c',
  house: '#dcd8cf',
  funnel: '#b8432f',
} as const;
const TOWN = { count: 64, near: 85, far: 430, clear: 70, lane: 26, seed: 7 } as const;
const RIVERSIDE = {
  count: 90,
  from: 1620,
  to: 490,
  lane: 36,
  spread: 380,
  gap: 6,
  attempts: 6,
  stride: 61,
  seed: 401,
} as const;
export const TOWN_CAPACITY = TOWN.count + RIVERSIDE.count;
const UP = new Vector3(0, 1, 0);
const TOWN_TONES = ['#d9d3c6', '#c8c1b3', '#b8b3a9', '#d3c8b1', '#aaa59c', '#c4b8a6'];
const ROOF = '#6d6a66';
const SHAFT_SEGMENTS = 48;
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

function tinted(geometry: BufferGeometry, side: string, top = side): BufferGeometry {
  const normal = geometry.getAttribute('normal');
  const [sideColour, topColour] = [new Color(side), new Color(top)];
  const colours = new Float32Array(normal.count * 3);
  for (let i = 0; i < normal.count; i += 1)
    (normal.getY(i) > 0.5 ? topColour : sideColour).toArray(colours, i * 3);
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

function box(size: [number, number, number], at: [number, number, number], colour: string) {
  return tinted(new BoxGeometry(...size).translate(...at), colour);
}

export function shipGeometry(): BufferGeometry {
  const half = HULL.length / 2;
  const beam = HULL.beam / 2;
  const plan = new Shape()
    .moveTo(-half, -beam)
    .lineTo(half - HULL.bow, -beam)
    .quadraticCurveTo(half, -beam * 0.4, half, 0)
    .quadraticCurveTo(half, beam * 0.4, half - HULL.bow, beam)
    .lineTo(-half, beam);
  const hull = new ExtrudeGeometry(plan, {
    depth: HULL.height,
    bevelEnabled: false,
    curveSegments: 4,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, -HULL.draught, 0);
  const deckY = HULL.height - HULL.draught;
  const parts = [tinted(hull, SHIP_COLOURS.hull, SHIP_COLOURS.deck)];
  for (let i = 0; i < 5; i += 1)
    parts.push(box([12, 1.4, 13], [-22 + i * 14, deckY + 0.7, 0], SHIP_COLOURS.hatch));
  parts.push(
    box([13, 12, 16], [-46, deckY + 6, 0], SHIP_COLOURS.house),
    box([6, 2.6, 21], [-42, deckY + 13.3, 0], SHIP_COLOURS.house),
    tinted(
      new CylinderGeometry(1.7, 1.9, 6, 12).translate(-50, deckY + 15, 0),
      SHIP_COLOURS.funnel,
    ),
    box([0.6, 9, 0.6], [46, deckY + 4.5, 0], SHIP_COLOURS.house),
  );
  return merged(parts);
}

export function townGeometry(): BufferGeometry {
  return merged([
    tinted(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), '#ffffff', ROOF),
    tinted(new BoxGeometry(0.22, 0.09, 0.28).translate(0.2, 1.045, -0.1), '#ffffff', ROOF),
  ]);
}

export interface Block {
  readonly matrix: Matrix4;
  readonly x: number;
  readonly z: number;
  readonly reach: number;
}

function hash(index: number): number {
  const value = Math.sin(index * 78.233 + TOWN.seed) * 43_758.5453;
  return value - Math.floor(value);
}

function addBlock(
  mesh: InstancedMesh,
  blocks: Block[],
  [at, size]: readonly [Vector3, Vector3],
  angle: number,
  tone: number,
) {
  const turn = new Quaternion().setFromAxisAngle(UP, angle);
  const matrix = new Matrix4().compose(at, turn, size);
  mesh.setColorAt(blocks.length, new Color(TOWN_TONES[tone % TOWN_TONES.length]));
  blocks.push({ matrix, x: at.x, z: at.z, reach: Math.hypot(size.x, size.z) / 2 });
}

function shaftTown(mesh: InstancedMesh, blocks: Block[]): void {
  for (let i = 0; blocks.length < TOWN.count && i < TOWN.count * 8; i += 1) {
    const angle = hash(i * 5) * 2 * Math.PI;
    const radius = TOWN.near + (TOWN.far - TOWN.near) * Math.sqrt(hash(i * 5 + 1));
    const x = Math.cos(angle) * radius;
    const dz = Math.sin(angle) * radius;
    const size = new Vector3(
      18 + 22 * hash(i * 5 + 2),
      6 + 15 * hash(i * 5 + 3) ** 2,
      12 + 14 * hash(i * 5 + 4),
    );
    const reach = Math.hypot(size.x, size.z) / 2;
    if (Math.abs(x) < TOWN.lane + reach || (Math.abs(x) < TOWN.clear && Math.abs(dz) < TOWN.clear))
      continue;
    const at = new Vector3(x, SURFACE.landY, TOWN_CENTRE_Z + dz);
    addBlock(mesh, blocks, [at, size], (hash(i) - 0.5) * 0.5, i);
  }
}

function riversideSpot(k: number, attempt: number): readonly [Vector3, Vector3] {
  const h = (n: number) => hash(RIVERSIDE.seed + k * RIVERSIDE.stride + attempt * 7 + n);
  const size = new Vector3(14 + 22 * h(1), 5 + 14 * h(2) ** 2, 10 + 14 * h(3));
  const reach = Math.hypot(size.x, size.z) / 2;
  const side = (k + attempt) % 2 === 0 ? -1 : 1;
  const x = side * (RIVERSIDE.lane + reach + RIVERSIDE.spread * h(4) ** 1.3);
  const distance = RIVERSIDE.to + (RIVERSIDE.from - RIVERSIDE.to) * ((k + h(5)) / RIVERSIDE.count);
  return [new Vector3(x, SURFACE.landY, worldZ(distance)), size];
}

function riversideTown(mesh: InstancedMesh, blocks: Block[]): void {
  const first = blocks.length;
  for (let k = 0; k < RIVERSIDE.count; k += 1) {
    for (let attempt = 0; attempt < RIVERSIDE.attempts; attempt += 1) {
      const spot = riversideSpot(k, attempt);
      const [at, size] = spot;
      const reach = Math.hypot(size.x, size.z) / 2;
      const crowded = blocks
        .slice(first)
        .some(
          (other) =>
            Math.hypot(other.x - at.x, other.z - at.z) < other.reach + reach + RIVERSIDE.gap,
        );
      if (crowded) continue;
      addBlock(
        mesh,
        blocks,
        spot,
        (hash(RIVERSIDE.seed + k * RIVERSIDE.stride - 1) - 0.5) * 0.4,
        k,
      );
      break;
    }
  }
}

export function townBlocks(mesh: InstancedMesh): Block[] {
  const blocks: Block[] = [];
  shaftTown(mesh, blocks);
  riversideTown(mesh, blocks);
  return blocks;
}

export function placeTown(
  mesh: InstancedMesh,
  blocks: readonly Block[],
  show: (block: Block) => boolean,
) {
  blocks.forEach((block, i) => mesh.setMatrixAt(i, show(block) ? block.matrix : HIDDEN));
  mesh.count = blocks.length;
  mesh.instanceMatrix.needsUpdate = true;
}

export function riverShaftGeometry(): BufferGeometry {
  const radius = RIVER_SHAFT.diameter / 2;
  const height = SURFACE.bankY - RIVER_SHAFT.bottomY;
  const wall = new CylinderGeometry(radius, radius, height, SHAFT_SEGMENTS, 1, true).translate(
    0,
    RIVER_SHAFT.bottomY + height / 2,
    0,
  );
  const floor = new CircleGeometry(radius, SHAFT_SEGMENTS)
    .rotateX(-Math.PI / 2)
    .translate(0, RIVER_SHAFT.bottomY, 0);
  return merged([wall, floor]).translate(0, 0, worldZ(RIVER_SHAFT.distance));
}
