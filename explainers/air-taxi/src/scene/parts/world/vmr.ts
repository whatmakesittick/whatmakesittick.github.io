import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Group,
  Mesh,
  Object3D,
  PlaneGeometry,
  RingGeometry,
  SRGBColorSpace,
} from 'three';
import type { BufferGeometry, MeshStandardMaterial } from 'three';
import type { Steps } from '@core/scene/pacing';
import { materialOf } from '../context';
import type { PartContext } from '../context';
import { deckMesh } from './deck';
import type { DeckSpec } from './deck';
import { VMR_SITE } from './geography';
import { merge, post, slab, stairFlight } from './kit';
import type { Point3 } from './kit';
import { finish, glowPoints, litGlass, rounded } from './props';
import { seeded, pick } from './random';
import { lightStuds, padLights } from './vdx';
import type { Site } from './vdx';

const HALF = VMR_SITE.half;
const DECK: DeckSpec = { min: [-HALF, -HALF], max: [HALF, HALF], pads: [[0, 0]] };
const FRAME = { beam: 0.7, column: 0.25, bays: [-12, -4, 4, 12] } as const;
const NET = { step: 2.5, reach: 1.6, lift: 0.7 } as const;
const TERMINAL = { min: [19, -13] as const, max: [35, 5] as const, height: 5.2 } as const;
const CLOCK = { x: 31, z: -13, size: 4, height: 14, face: 1.3 } as const;
const PLAZA = { x: 0, z: -20, w: 150, d: 120, y: 0.3 } as const;
const CARS = {
  x: -62,
  z: -58,
  rows: 2,
  perRow: 10,
  gap: 3,
  colors: ['#f1f1ef', '#c9ccd0', '#1c1e22', '#8a8f96', '#a3251f', '#26446b'],
} as const;

export function beam(from: Point3, to: Point3, size: number, depth = size): BufferGeometry {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const length = Math.hypot(dx, dy, dz);
  const geometry = new BoxGeometry(length, size, depth);
  geometry.rotateZ(Math.atan2(dy, Math.hypot(dx, dz)));
  geometry.rotateY(-Math.atan2(dz, dx));
  return geometry.translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
}

function frame(top: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [
    slab([-HALF, top - FRAME.beam, -HALF], [HALF, top - 0.05, HALF]),
  ];
  const under = top - FRAME.beam;
  FRAME.bays.forEach((x) =>
    FRAME.bays.forEach((z) =>
      parts.push(
        slab([x - FRAME.column, 0, z - FRAME.column], [x + FRAME.column, under, z + FRAME.column]),
      ),
    ),
  );
  const [a, , , d] = FRAME.bays;
  for (let i = 0; i < FRAME.bays.length - 1; i += 1) {
    const [p, q] = [FRAME.bays[i], FRAME.bays[i + 1]];
    parts.push(beam([p, 0.4, a], [q, under, a], 0.16), beam([q, 0.4, d], [p, under, d], 0.16));
    parts.push(beam([a, 0.4, q], [a, under, p], 0.16), beam([d, 0.4, p], [d, under, q], 0.16));
  }
  for (let s = -HALF; s <= HALF; s += NET.step) {
    for (const [x, z, ox, oz] of [
      [s, -HALF, 0, -1],
      [s, HALF, 0, 1],
      [-HALF, s, -1, 0],
      [HALF, s, 1, 0],
    ] as const)
      parts.push(
        beam([x, top - 0.2, z], [x + ox * NET.reach, top + NET.lift, z + oz * NET.reach], 0.06),
      );
  }
  const r = HALF + NET.reach;
  const y = top + NET.lift;
  parts.push(
    beam([-r, y, -r], [r, y, -r], 0.07),
    beam([-r, y, r], [r, y, r], 0.07),
    beam([-r, y, -r], [-r, y, r], 0.07),
    beam([r, y, -r], [r, y, r], 0.07),
  );
  return parts;
}

function stairs(top: number): BufferGeometry[] {
  const flight = stairFlight(top, 1.4).translate(-HALF - 0.5 - top * 1.55, 0, -HALF - 1.4);
  const landing = slab([-HALF - 0.6, top - 0.3, -HALF - 2.2], [-HALF + 1.5, top - 0.02, -HALF]);
  return [flight, landing];
}

function terminal(context: PartContext, glassy: MeshStandardMaterial): Mesh[] {
  const [x0, z0] = TERMINAL.min;
  const [x1, z1] = TERMINAL.max;
  const h = TERMINAL.height;
  const body = [
    slab([x0, 0, z0], [x1, h, z1]),
    slab([x0 - 0.2, h, z0 - 0.2], [x1 + 0.2, h + 0.6, z1 + 0.2]),
  ];
  const tower = slab(
    [CLOCK.x - CLOCK.size / 2, 0, CLOCK.z - 0.3],
    [CLOCK.x + CLOCK.size / 2, CLOCK.height, CLOCK.z + CLOCK.size - 0.3],
  );
  const glass = [
    slab([x0 + 1, 0.4, z0 - 0.06], [CLOCK.x - 3, 3.4, z0 + 0.1]),
    slab([x0 - 0.06, 0.4, z0 + 2], [x0 + 0.1, 3.4, z1 - 2]),
  ];
  const faceY = CLOCK.height - 2.6;
  const face = new CircleGeometry(CLOCK.face, 24)
    .rotateY(Math.PI)
    .translate(CLOCK.x, faceY, CLOCK.z - 0.32);
  const rim = new RingGeometry(CLOCK.face, CLOCK.face + 0.15, 24)
    .rotateY(Math.PI)
    .translate(CLOCK.x, faceY, CLOCK.z - 0.33);
  const hands = [
    beam([CLOCK.x, faceY, CLOCK.z - 0.36], [CLOCK.x + 0.5, faceY + 0.7, CLOCK.z - 0.36], 0.08),
    beam([CLOCK.x, faceY, CLOCK.z - 0.36], [CLOCK.x - 0.9, faceY + 0.1, CLOCK.z - 0.36], 0.06),
  ];
  const ramp = beam([8, PLAZA.y, -15.5], [x0, 0.9, -15.5], 0.25, 3);
  const railPosts = Array.from({ length: 8 }, (_, i) =>
    post([8 + i * ((x0 - 8) / 7), PLAZA.y + (0.6 * i) / 7, -14], 1, 0.03),
  );
  const rails = [beam([8, PLAZA.y + 1, -14], [x0, 1.9, -14], 0.05)];
  return [
    merge(context, [...body, tower, face], finish(context, 'white'), 'terminal'),
    merge(context, glass, glassy, 'terminalGlass'),
    merge(context, [rim, ...hands], finish(context, 'dark'), 'clockHands'),
    merge(context, [ramp], finish(context, 'concrete'), 'ramp'),
    merge(context, [...railPosts, ...rails], finish(context, 'gold'), 'rails'),
  ];
}

const PAVING = {
  stone: '#c7b08f',
  inlay: '#b3836b',
  joint: 'rgba(70, 50, 35, 0.22)',
  rim: '#8f8577',
  green: '#4f6b38',
  shrub: '#3a5429',
  tile: 1.2,
  band: 12,
  inlayWidth: 0.5,
  planter: 4.4,
  planterStep: 16,
  edge: 8,
} as const;

function planter(pen: CanvasRenderingContext2D, x: number, z: number): void {
  const half = PAVING.planter / 2;
  pen.fillStyle = PAVING.rim;
  pen.fillRect(x - half, z - half, PAVING.planter, PAVING.planter);
  pen.fillStyle = PAVING.green;
  pen.fillRect(x - half + 0.3, z - half + 0.3, PAVING.planter - 0.6, PAVING.planter - 0.6);
  pen.fillStyle = PAVING.shrub;
  pen.beginPath();
  pen.arc(x - 0.3, z - 0.2, 1.7, 0, Math.PI * 2);
  pen.arc(x + 0.7, z + 0.6, 1.2, 0, Math.PI * 2);
  pen.fill();
}

function paving(pen: CanvasRenderingContext2D): void {
  const x0 = PLAZA.x - PLAZA.w / 2;
  const z0 = PLAZA.z - PLAZA.d / 2;
  pen.fillStyle = PAVING.stone;
  pen.fillRect(x0, z0, PLAZA.w, PLAZA.d);
  pen.strokeStyle = PAVING.joint;
  pen.lineWidth = 0.06;
  pen.beginPath();
  for (let x = x0; x <= x0 + PLAZA.w; x += PAVING.tile) {
    pen.moveTo(x, z0);
    pen.lineTo(x, z0 + PLAZA.d);
  }
  for (let z = z0; z <= z0 + PLAZA.d; z += PAVING.tile) {
    pen.moveTo(x0, z);
    pen.lineTo(x0 + PLAZA.w, z);
  }
  pen.stroke();
  pen.fillStyle = PAVING.inlay;
  for (let x = x0 + PAVING.band / 2; x < x0 + PLAZA.w; x += PAVING.band)
    pen.fillRect(x - PAVING.inlayWidth / 2, z0, PAVING.inlayWidth, PLAZA.d);
  for (let z = z0 + PAVING.band / 2; z < z0 + PLAZA.d; z += PAVING.band)
    pen.fillRect(x0, z - PAVING.inlayWidth / 2, PLAZA.w, PAVING.inlayWidth);
  for (let x = x0 + PAVING.edge; x < x0 + PLAZA.w; x += PAVING.planterStep) {
    planter(pen, x, z0 + PAVING.edge);
    planter(pen, x, z0 + PLAZA.d - PAVING.edge);
  }
  for (
    let z = z0 + PAVING.edge + PAVING.planterStep;
    z < z0 + PLAZA.d - PAVING.edge;
    z += PAVING.planterStep
  )
    planter(pen, x0 + PLAZA.w - PAVING.edge, z);
}

function plaza(context: PartContext): Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const pen = canvas.getContext('2d', { willReadFrequently: context.software });
  if (pen) {
    const sx = 512 / PLAZA.w;
    const sz = 512 / PLAZA.d;
    pen.setTransform(sx, 0, 0, sz, (PLAZA.w / 2 - PLAZA.x) * sx, (PLAZA.d / 2 - PLAZA.z) * sz);
    paving(pen);
    pen.fillStyle = '#3a3c40';
    pen.fillRect(CARS.x - 4, CARS.z - 8, CARS.perRow * CARS.gap + 8, 24);
    pen.strokeStyle = '#e8e8e4';
    pen.lineWidth = 0.15;
    for (let i = 0; i <= CARS.perRow; i += 1) {
      pen.beginPath();
      pen.moveTo(CARS.x + i * CARS.gap - CARS.gap / 2, CARS.z - 6);
      pen.lineTo(CARS.x + i * CARS.gap - CARS.gap / 2, CARS.z + 14);
      pen.stroke();
    }
  }
  const map = context.tracker.track(new CanvasTexture(canvas));
  map.colorSpace = SRGBColorSpace;
  const geometry = context.tracker.track(new PlaneGeometry(PLAZA.w, PLAZA.d)).rotateX(-Math.PI / 2);
  const mesh = new Mesh(geometry, materialOf(context, 'vertiport', { map, roughness: 0.9 }));
  mesh.position.set(PLAZA.x, PLAZA.y, PLAZA.z);
  mesh.name = 'plaza';
  return mesh;
}

function cars(context: PartContext): Mesh[] {
  const random = seeded(11);
  const byColor = new Map<string, BufferGeometry[]>();
  for (let row = 0; row < CARS.rows; row += 1) {
    for (let i = 0; i < CARS.perRow; i += 1) {
      if (random() < 0.25) continue;
      const color = pick(random, CARS.colors);
      const z = CARS.z + row * 8;
      const shell = rounded([1.85, 1.45, 4.5], 0.35, [CARS.x + i * CARS.gap, PLAZA.y, z]);
      byColor.set(color, [...(byColor.get(color) ?? []), shell]);
    }
  }
  return [...byColor].map(([color, parts]) =>
    merge(
      context,
      parts,
      materialOf(context, 'vertiport', { color, roughness: 0.3, metalness: 0.6 }),
      'cars',
    ),
  );
}

export function* buildVmr(context: PartContext): Steps<Site> {
  const group = new Group();
  group.name = 'vmr';
  const top = VMR_SITE.deck;
  group.add(
    deckMesh(context, DECK, top),
    merge(context, [...frame(top), ...stairs(top)], finish(context, 'white'), 'frame'),
  );
  yield;
  const lights = padLights(DECK.min, DECK.max, DECK.pads, top + 0.05);
  const glass = litGlass(context);
  group.add(
    lightStuds(context, lights),
    ...terminal(context, glass),
    plaza(context),
    ...cars(context),
  );
  yield;
  const glows = [
    glowPoints(context, lights, '#5dff9a', 1.1),
    glowPoints(
      context,
      [
        [TERMINAL.min[0] + 3, 3.8, TERMINAL.min[1] - 0.6],
        [TERMINAL.min[0] + 9, 3.8, TERMINAL.min[1] - 0.6],
        [CLOCK.x, CLOCK.height + 0.4, CLOCK.z + 1.7],
      ],
      '#ffd59a',
      3,
    ),
  ];
  group.add(...glows);
  const anchor = new Object3D();
  anchor.position.set(0, top, 0);
  group.add(anchor);
  group.position.x = VMR_SITE.x;
  return { group, deck: anchor, glows, glass };
}
