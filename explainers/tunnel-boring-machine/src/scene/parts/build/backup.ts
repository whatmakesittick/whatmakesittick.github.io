import {
  CanvasTexture,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Object3D,
  RepeatWrapping,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';
import { BACKUP } from '../../../model/layout';
import { FINISH } from '../../finishes';
import { materialOf, meshOf, merged } from '../context';
import type { PartContext } from '../context';
import { bar, box, paint, rgb, rod } from './geometry';
import { cabin, cabinet, crate, cylinderTank, drum, saddles, tank, transformer } from './kit';
import { R_IN } from './segments';

export const COLUMN_X = 3.2;
export const DECKS = {
  bridge: { y: -1.5, x: [2.6, 5.4] },
  lower: { y: -2.6, x: [3.4, 5.8] },
  upper: { y: 0.9, x: [-5.3, 5.3] },
} as const;
const TOP_Y = 3.6;
const FRAME_STEP = 5.5;
export const PIPES = [
  { x: -4.75, y: -4.3 },
  { x: -4.2, y: -4.95 },
] as const;
const PIPE_R = BACKUP.pipeDiameter / 2;
const PIPE_FRONT = -17.5;
const BRIDGE_END = BACKUP.bridge[1];
const FRAME = rgb('#4d5a66');
const RAIL = rgb('#d8a92b');
const DARK = rgb('#2a2e33');
const CABIN = rgb('#c9cdd0');
const TANK = rgb('#8a9399');
const DRUM = rgb('#a4462e');

const at = (x: number, y: number, z: number) => new Vector3(x, y, z);

function railY(x: number): number {
  return -Math.sqrt(R_IN * R_IN - x * x) + 0.34;
}

function handrail(x: number, y: number, z0: number, z1: number, parts: BufferGeometry[]) {
  parts.push(bar(at(x, y + 1.1, z0), at(x, y + 1.1, z1), 0.05, 0.05, RAIL));
  parts.push(bar(at(x, y + 0.55, z0), at(x, y + 0.55, z1), 0.04, 0.04, RAIL));
  for (let z = z0; z >= z1 - 1e-3; z -= 2.75)
    parts.push(bar(at(x, y, z), at(x, y + 1.1, z), 0.05, 0.05, RAIL));
}

function gantryFrames(z0: number, z1: number, parts: BufferGeometry[]) {
  for (let z = z0; z >= z1 - 1e-3; z -= FRAME_STEP) {
    [-1, 1].forEach((side) => {
      const x = side * COLUMN_X;
      parts.push(bar(at(x, railY(x), z), at(x, TOP_Y, z), 0.32, 0.32, FRAME));
      parts.push(box([0.5, 0.4, 1.4], [x, railY(x) - 0.05, z], DARK));
      parts.push(
        bar(
          at(x, DECKS.lower.y - 0.15, z),
          at(side * 5.9, DECKS.lower.y - 0.15, z),
          0.22,
          0.3,
          FRAME,
        ),
      );
    });
    parts.push(
      bar(at(-5.4, DECKS.upper.y - 0.18, z), at(5.4, DECKS.upper.y - 0.18, z), 0.24, 0.34, FRAME),
    );
    parts.push(bar(at(-COLUMN_X, TOP_Y, z), at(COLUMN_X, TOP_Y, z), 0.3, 0.4, FRAME));
  }
  [-1, 1].forEach((side) => {
    [DECKS.upper.y - 0.18, TOP_Y].forEach((y) =>
      parts.push(bar(at(side * COLUMN_X, y, z0), at(side * COLUMN_X, y, z1), 0.26, 0.36, FRAME)),
    );
    handrail(side * 5.25, DECKS.upper.y, z0, z1, parts);
    handrail(side * 3.45, DECKS.lower.y, z0, z1, parts);
  });
}

function contents(g: number, z0: number, parts: BufferGeometry[]) {
  const deck = DECKS.upper.y;
  if (g === 0) {
    parts.push(...cabin([-2.6, deck + 1.25, z0 - 5], [3.4, 2.5, 6], CABIN));
    [0, 1, 2].forEach((i) =>
      parts.push(...transformer([2.4, deck + 0.85, z0 - 12 - i * 2.7], TANK)),
    );
    [0, 1, 2, 3].forEach((i) =>
      parts.push(
        ...cabinet([4.3, DECKS.lower.y + 0.95, z0 - 3 - i * 1.3], [0.7, 1.9, 1.2], CABIN, 1),
      ),
    );
  } else if (g === 1) {
    [0, 1].forEach((i) =>
      parts.push(...cylinderTank(at(2.2, deck, z0 - 6 - i * 7), 0.85, 2.3, TANK)),
    );
    parts.push(bar(at(0, TOP_Y - 0.4, z0), at(0, TOP_Y - 0.4, z0 - 22), 0.3, 0.5, RAIL));
    parts.push(box([1.0, 0.6, 1.4], [0, TOP_Y - 0.95, z0 - 9], DARK));
    parts.push(rod(at(0, TOP_Y - 1.25, z0 - 9), at(0, deck + 1.2, z0 - 9), 0.025, DARK, 4));
    [0, 1, 2].forEach((i) =>
      parts.push(...crate([-3.2 + i * 1.5, deck + 0.52, z0 - 15], rgb('#8b6d47'))),
    );
    [0, 1].forEach((i) =>
      parts.push(
        ...cabinet([4.3, DECKS.lower.y + 0.95, z0 - 4 - i * 1.3], [0.7, 1.9, 1.2], CABIN, 1),
      ),
    );
  } else {
    parts.push(...drum(at(0, deck + 1.6, z0 - 8), 1.5, 2.0, DRUM));
    [-1, 1].forEach((side) =>
      parts.push(box([0.3, 1.8, 0.3], [side * 1.4, deck + 0.8, z0 - 8], FRAME)),
    );
    const from = at(-2.6, deck + 1.0, z0 - 16);
    const to = at(-0.6, deck + 1.0, z0 - 16);
    parts.push(...tank(from, to, 0.9, TANK), ...saddles(from, to, 0.9, deck));
    for (let k = 0; k < 6; k += 1)
      parts.push(
        rod(
          at(2.5 + (k % 3) * 0.55, deck + 0.3 + Math.floor(k / 3) * 0.5, z0 - 2),
          at(2.5 + (k % 3) * 0.55, deck + 0.3 + Math.floor(k / 3) * 0.5, z0 - 14),
          0.24,
          TANK,
          8,
        ),
      );
    if (g === 3)
      parts.push(rod(at(-1.7, 5.2, z0 - 18), at(-1.7, 5.2, z0 - 22), 0.75, rgb('#c9b27a'), 16));
  }
}

function bridge(parts: BufferGeometry[]) {
  const z0 = -15.8;
  const z1 = BRIDGE_END;
  [-1, 1].forEach((side) => {
    const x = side * 2.8;
    [2.8, -1.3].forEach((y) => parts.push(bar(at(x, y, z0), at(x, y, z1), 0.35, 0.45, FRAME)));
    for (let z = z0; z > z1; z -= 4) {
      parts.push(bar(at(x, -1.3, z), at(x, 2.8, z - 2), 0.2, 0.2, FRAME));
      parts.push(bar(at(x, 2.8, z - 2), at(x, -1.3, z - 4), 0.2, 0.2, FRAME));
      parts.push(bar(at(x, -1.3, z), at(side * 5.4, -1.3, z), 0.2, 0.25, FRAME));
    }
    handrail(side * 5.3, DECKS.bridge.y, z0 - 1, z1, parts);
  });
  for (let z = z0; z > z1; z -= 4)
    parts.push(bar(at(-2.8, 2.8, z), at(2.8, 2.8, z), 0.25, 0.3, FRAME));
  parts.push(bar(at(0, 2.3, -16.5), at(0, 2.3, -36), 0.3, 0.45, RAIL));
  parts.push(box([1.1, 0.7, 1.6], [0, 1.75, -24], DARK));
  parts.push(rod(at(0, 1.4, -24), at(0, -2.2, -24), 0.03, DARK, 4));
  [-0.85, 0.85].forEach((x) =>
    parts.push(bar(at(x, -6.35, -13.6), at(x, -6.35, -22.5), 0.2, 0.3, FRAME)),
  );
  for (let z = -14; z > -22.5; z -= 0.8)
    parts.push(rod(at(-0.85, -6.18, z), at(0.85, -6.18, z), 0.07, DARK, 6));
}

function deckSlabs(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const slab = (x0: number, x1: number, y: number, z0: number, z1: number) => {
    parts.push(box([Math.abs(x1 - x0), 0.06, z0 - z1], [(x0 + x1) / 2, y - 0.03, (z0 + z1) / 2]));
  };
  [-1, 1].forEach((s) =>
    slab(s * DECKS.bridge.x[0], s * DECKS.bridge.x[1], DECKS.bridge.y, -16.5, BRIDGE_END),
  );
  for (let g = 0; g < BACKUP.gantries; g += 1) {
    const z0 = BRIDGE_END - g * BACKUP.gantryLength;
    const z1 = z0 - BACKUP.gantryLength;
    slab(DECKS.upper.x[0], DECKS.upper.x[1], DECKS.upper.y, z0, z1);
    [-1, 1].forEach((s) => slab(s * DECKS.lower.x[0], s * DECKS.lower.x[1], DECKS.lower.y, z0, z1));
  }
  const geometry = merged(parts);
  const position = geometry.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 1) {
    uv[i * 2] = position.getX(i) * 2.5;
    uv[i * 2 + 1] = position.getZ(i) * 2.5;
  }
  return geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
}

function gratingTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = '#1b1d1f';
    g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#9aa0a5';
    for (let i = 0; i < 32; i += 8) g.fillRect(0, i, 32, 3);
    for (let i = 0; i < 32; i += 16) g.fillRect(i, 0, 2, 32);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

function pipes(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  PIPES.forEach(({ x, y }, i) => {
    const tone = rgb(i === 0 ? '#7c8a94' : '#6b6f63');
    parts.push(rod(at(x, y, PIPE_FRONT), at(x, y, BACKUP.end - 2), PIPE_R, tone, 16));
    parts.push(
      rod(at(x, y - PIPE_R, PIPE_FRONT), at(x, DECKS.bridge.y - 0.3, PIPE_FRONT), PIPE_R, tone, 16),
    );
    for (let z = PIPE_FRONT - 0.3; z > BACKUP.end; z -= 6)
      parts.push(rod(at(x, y, z), at(x, y, z - 0.12), PIPE_R + 0.06, tone, 12, true));
  });
  return merged(parts);
}

export function dashTubes(): BufferGeometry {
  const parts = PIPES.map(({ x, y }, i) => {
    const tube = new CylinderGeometry(
      PIPE_R + 0.035,
      PIPE_R + 0.035,
      PIPE_FRONT - BACKUP.end,
      12,
      1,
      true,
    )
      .rotateX(Math.PI / 2)
      .translate(x, y, (PIPE_FRONT + BACKUP.end) / 2);
    const plain = paint(tube, i === 0 ? [1, 1, 1] : [0, 0, 0]);
    const uv = plain.getAttribute('uv');
    const position = plain.getAttribute('position');
    for (let k = 0; k < uv.count; k += 1) uv.setY(k, ((i === 0 ? 1 : -1) * position.getZ(k)) / 3);
    return plain;
  });
  return merged(parts);
}

export interface Backup {
  readonly root: Group;
  readonly gantries: Object3D;
  readonly pipes: Object3D;
}

export function buildBackup(context: PartContext): Backup {
  const parts: BufferGeometry[] = [];
  bridge(parts);
  for (let g = 0; g < BACKUP.gantries; g += 1) {
    const z0 = BRIDGE_END - g * BACKUP.gantryLength;
    gantryFrames(z0, z0 - BACKUP.gantryLength, parts);
    contents(g, z0, parts);
  }
  const frameFinish = { ...FINISH.machinePaint, color: '#ffffff', vertexColors: true };
  const grating = context.tracker.track(gratingTexture());
  const deckFinish = { ...FINISH.machineDark, color: '#ffffff', vertexColors: true, map: grating };
  const root = new Group();
  root.name = 'backup';
  const gantries = new Object3D();
  gantries.position.set(-3.5, DECKS.upper.y + 2.2, BRIDGE_END - 8);
  const pipeAnchor = new Object3D();
  pipeAnchor.position.set(PIPES[0].x, PIPES[0].y + 0.3, -60);
  root.add(
    meshOf(context, merged(parts), materialOf(context, 'gantries', frameFinish)),
    meshOf(context, deckSlabs(), materialOf(context, 'gantries', deckFinish)),
    meshOf(
      context,
      pipes(),
      materialOf(context, 'slurryPipes', {
        ...FINISH.machinePaint,
        color: '#ffffff',
        vertexColors: true,
      }),
    ),
    gantries,
    pipeAnchor,
  );
  return { root, gantries, pipes: pipeAnchor };
}
