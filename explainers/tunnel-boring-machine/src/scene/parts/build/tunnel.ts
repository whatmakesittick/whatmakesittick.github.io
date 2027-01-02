import { Color, Group, Object3D } from 'three';
import type { BufferGeometry, Mesh, Texture } from 'three';
import { FULL_TURN, wrapInto } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { meshOf } from '@core/scene/meshes';
import type { CutId, RunReading } from '../../../ids';
import { RING } from '../../../model/constants';
import { BACKUP, NEAR_RINGS, RING_FRONT_Z, SHIELD } from '../../../model/layout';
import { axisYAt } from '../../../model/route';
import { FINISH } from '../../finishes';
import { instancedOf, materialOf, merged } from '../context';
import type { PartContext } from '../context';
import { KEPT, PAINT, REMOVED, at, bar, hash, lampBox, rgb, rod, sweep, v2 } from './geometry';
import type { Rgb, Window } from './geometry';
import { R_IN, R_OUT, ringGeometry } from './segments';
import { lit } from './shading';
import type { StreakUniforms } from './shading';
import { TAIL_LAMPS } from './tail';
import { ringJoints } from './tailFace';
import { tunnelTexture } from './textures';

const FAR_END = 1200;
const NEAR_COUNT = NEAR_RINGS + 3;
const STEP = 80;
const BEND = [130, 320] as const;
const DISTANCE_STEPS = 100;
const SHIFT_STEPS = 1000;
const POST_STEP = 6;
const LAMP = [-5.9, 3.2, 12, 60] as const;
const WALK_Y = -6.0;
const STEEL = rgb('#7d8489');
const TRAY = rgb('#9aa1a6');
const FRONT = SHIELD.sections.tail[1] - 2;
const BACK = -FAR_END - POST_STEP;
const wall = (y: number, inset: number) => -Math.sqrt(R_IN * R_IN - y * y) + inset;
const LONGS: readonly (readonly [x: number, y: number, w: number, h: number, tone: Rgb])[] = [
  [0, WALK_Y - 0.04, 4.8, 0.08, rgb('#5d6266')],
  ...[-1, 1].flatMap((s) => [
    [s * 3.2, wall(3.2, 0.18), 0.14, 0.16, STEEL] as const,
    [s * 2.45, WALK_Y + 0.5, 0.05, 0.05, TRAY] as const,
  ]),
  ...[1.0, 1.7, 2.4].map((y) => [wall(y, 0.35), y, 0.5, 0.06, TRAY] as const),
];

export interface RingFrame {
  travel: number;
  newest: number;
  streak: number;
}

export function ringFront(frame: RingFrame, n: number): number {
  return RING_FRONT_Z - frame.travel + RING.width * n;
}

function gradeOffset(distance: number, here: number, z: number): number {
  const ramp = Math.min(1, Math.max(0, (-z - BEND[0]) / (BEND[1] - BEND[0])));
  return ramp && (axisYAt(distance - z) - here) * ramp * ramp * (3 - 2 * ramp);
}

interface Layers {
  depths: Float64Array;
  starts: Uint32Array;
  order: Uint32Array;
}

function layersOf(base: Float32Array, count: number): Layers {
  const depthOf = (i: number) => base[i * 3 + 2];
  const order = Uint32Array.from({ length: count }, (_, i) => i).sort(
    (a, b) => depthOf(b) - depthOf(a),
  );
  const starts: number[] = [];
  order.forEach((i, j) => {
    if (j === 0 || depthOf(i) !== depthOf(order[j - 1])) starts.push(j);
  });
  return {
    depths: Float64Array.from(starts, (j) => depthOf(order[j])),
    starts: Uint32Array.from([...starts, count]),
    order,
  };
}

function bender(mesh: Mesh) {
  const position = mesh.geometry.getAttribute('position');
  const base = Float32Array.from(position.array);
  const { depths, starts, order } = layersOf(base, position.count);
  const lifts = new Float64Array(depths.length);
  let lastDistance = Number.NaN;
  let lastShift = Number.NaN;
  const lift = (k: number, value: number) => {
    lifts[k] = value;
    for (let j = starts[k]; j < starts[k + 1]; j += 1) {
      const i = order[j];
      position.setY(i, base[i * 3 + 1] + value);
    }
  };
  return (distance: number) => {
    const step = Math.round(distance * DISTANCE_STEPS);
    const shift = Math.round(mesh.position.z * SHIFT_STEPS);
    if (step === lastDistance && shift === lastShift) return;
    lastDistance = step;
    lastShift = shift;
    const here = axisYAt(distance);
    let changed = false;
    for (let k = 0; k < depths.length; k += 1) {
      const value = gradeOffset(distance, here, depths[k] + mesh.position.z);
      if (value === lifts[k]) continue;
      lift(k, value);
      changed = true;
    }
    if (changed) position.needsUpdate = true;
  };
}

function farTube(window: Window, steps: number): BufferGeometry {
  const profile = [
    ...Array.from({ length: FAR_END / STEP + 1 }, (_, i) => [R_IN, -i * STEP] as [number, number]),
    ...Array.from({ length: 6 }, (_, i) => [R_OUT, -FAR_END + i * 240] as [number, number]),
  ];
  return sweep(v2(profile), window, {
    steps,
    shade: () => [0.92, 0.92, 0.92],
    uv: (phi, _r, z) => [phi / FULL_TURN, z / RING.width],
  });
}

function fittings(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const run = (z0: number, make: (a: number, b: number) => BufferGeometry) => {
    for (let a = z0; a > BACK; a -= STEP) parts.push(make(a, Math.max(BACK, a - STEP)));
  };
  LONGS.forEach(([x, y, w, h, tone], k) =>
    run(k < 5 ? FRONT : BACKUP.end, (a, b) => bar(at(x, y, a), at(x, y, b), w, h, tone)),
  );
  run(BACKUP.end - 6, (a, b) =>
    rod(at(-1.7, 5.2, a), at(-1.7, 5.2, b), 0.6, rgb('#c9b27a'), 6, true),
  );
  for (let z = FRONT; z > BACKUP.end - 40; z -= POST_STEP)
    [-1, 1].forEach((s) =>
      parts.push(
        bar(at(s * 2.45, WALK_Y, z), at(s * 2.45, WALK_Y + 1, z), 0.05, 0.05, TRAY),
        bar(at(s * 1.6, WALK_Y - 0.08, z), at(s * 1.6, 0.3 - R_IN, z), 0.12, 0.12, STEEL),
      ),
    );
  return merged(parts);
}

export function buildTunnel(context: PartContext, pieces: Texture, uS: StreakUniforms['uS']) {
  const near = lit(
    materialOf(context, UNDIMMED_GROUP, { ...FINISH.concrete, map: pieces }),
    'near',
    { lamps: TAIL_LAMPS, look: [0.7, 0.3, 8, 0], pool: [{ uS, uP: { value: 0 } }, 6, 0.22] },
  );
  const uP = { value: 0 };
  const angle = Math.atan2(LAMP[1], LAMP[0]).toFixed(3);
  const far = lit(
    materialOf(context, UNDIMMED_GROUP, {
      ...FINISH.concrete,
      map: context.tracker.track(tunnelTexture()),
    }),
    'far',
    {
      pool: [
        { uS, uP },
        LAMP[2],
        1.1,
        `(.2+.8*exp(-pow(abs(mod(vPA-${angle}+3.14159,6.28318)-3.14159)/.55,2.)))`,
      ],
    },
  );
  const rings = [ringGeometry(), merged([ringGeometry(KEPT), ringJoints()])].map((geometry) => {
    const mesh = instancedOf(context, geometry, near, NEAR_COUNT);
    mesh.frustumCulled = false;
    return mesh;
  });
  const farRemoved = meshOf(context, farTube(REMOVED, 14), far);
  const fit = meshOf(context, fittings(), materialOf(context, UNDIMMED_GROUP, PAINT));
  const lamps = meshOf(
    context,
    merged(Array.from({ length: LAMP[3] }, (_, i) => lampBox(LAMP[0], LAMP[1], -i * LAMP[2]))),
    materialOf(context, UNDIMMED_GROUP, FINISH.lamp),
  );
  const bent = [meshOf(context, farTube(KEPT, 24), far), farRemoved, fit, lamps];
  bent.forEach((mesh) => (mesh.frustumCulled = false));
  const benders = bent.map(bender);
  const root = new Group();
  root.add(...rings, ...bent);
  const dummy = new Object3D();
  const tint = new Color();
  let placedTravel = Number.NaN;
  let placedNewest = Number.NaN;
  let tintedNewest = Number.NaN;
  const placeRings = (frame: RingFrame) => {
    if (frame.travel === placedTravel && frame.newest === placedNewest) return;
    placedTravel = frame.travel;
    placedNewest = frame.newest;
    for (let i = 0; i < NEAR_COUNT; i += 1) {
      dummy.position.z = ringFront(frame, frame.newest - i) - RING.width / 2;
      dummy.updateMatrix();
      rings.forEach((mesh) => mesh.setMatrixAt(i, dummy.matrix));
    }
    rings.forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
  };
  const tintRings = (newest: number) => {
    if (newest === tintedNewest) return;
    tintedNewest = newest;
    for (let i = 0; i < NEAR_COUNT; i += 1) {
      tint.setScalar(0.94 + 0.08 * hash((newest - i) * 0.7731));
      rings.forEach((mesh) => mesh.setColorAt(i, tint));
    }
    rings.forEach((mesh) => {
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  };
  return {
    root,
    setState(frame: RingFrame, run: RunReading, cut: CutId) {
      placeRings(frame);
      tintRings(frame.newest);
      rings.forEach((mesh, k) => (mesh.visible = (cut === 'none') === !k));
      bent[0].position.z = farRemoved.position.z =
        ringFront(frame, frame.newest - NEAR_COUNT + 1) - RING.width;
      farRemoved.visible = cut === 'none';
      fit.position.z = -wrapInto(frame.travel, POST_STEP);
      lamps.position.z = uP.value = BACKUP.end - wrapInto(frame.travel, LAMP[2]);
      benders.forEach((bend) => bend(run.distance));
    },
  };
}
