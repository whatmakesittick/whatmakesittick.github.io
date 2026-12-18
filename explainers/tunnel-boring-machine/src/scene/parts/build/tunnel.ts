import { Color, Group, Object3D, Vector3 } from 'three';
import type { BufferGeometry, InstancedMesh, Mesh } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { CutId, RunReading } from '../../../ids';
import { RING } from '../../../model/constants';
import { BACKUP, NEAR_RINGS, RING_FRONT_Z, SHIELD } from '../../../model/layout';
import { axisYAt } from '../../../model/route';
import { FINISH } from '../../finishes';
import { instancedOf, materialOf, meshOf, merged } from '../context';
import type { PartContext } from '../context';
import { KEPT, REMOVED, bar, hash, rgb, rod, sweep, v2 } from './geometry';
import type { Window } from './geometry';
import { R_IN, R_OUT, ringGeometry } from './segments';
import { lampLit, streaked } from './shading';
import type { LampLook, StreakUniforms } from './shading';
import { TAIL_LAMPS } from './tail';
import { tunnelTexture } from './textures';
import type { Texture } from 'three';

export const FAR_END = 1200;
const NEAR_COUNT = NEAR_RINGS + 3;
const FAR_STEP = 40;
const BEND = [130, 320] as const;
const POST_STEP = 6;
export const TUNNEL_LAMP = { step: 12, count: 90, x: -5.9, y: 3.2 } as const;
export const WALKWAY = { y: -6.0, x: [-2.4, 2.4] } as const;
const RAIL_X = 3.2;
const DUCT = { x: -1.7, y: 5.2, r: 0.6 } as const;
const FAR_POOL = { glow: 1.1, width: 0.55 } as const;
const SECTION_LOOK: LampLook = { gain: 0.7, wrap: 0.3, shine: 8, spec: 0 };

export interface RingFrame {
  travel: number;
  newest: number;
  streak: number;
}

export function ringFront(frame: RingFrame, n: number): number {
  return RING_FRONT_Z - frame.travel + RING.width * n;
}

export function gradeOffset(distance: number, z: number): number {
  const ramp = Math.min(1, Math.max(0, (-z - BEND[0]) / (BEND[1] - BEND[0])));
  if (ramp === 0) return 0;
  return (axisYAt(distance - z) - axisYAt(distance)) * ramp * ramp * (3 - 2 * ramp);
}

class Bender {
  private readonly base: Float32Array;
  private lastKey = '';
  private readonly mesh: Mesh;

  constructor(mesh: Mesh) {
    this.mesh = mesh;
    this.base = Float32Array.from(mesh.geometry.getAttribute('position').array);
  }

  bend(distance: number): void {
    const key = `${distance.toFixed(2)}|${this.mesh.position.z.toFixed(3)}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const position = this.mesh.geometry.getAttribute('position');
    const cache = new Map<number, number>();
    for (let i = 0; i < position.count; i += 1) {
      const z = this.base[i * 3 + 2];
      let lift = cache.get(z);
      if (lift === undefined) {
        lift = gradeOffset(distance, z + this.mesh.position.z);
        cache.set(z, lift);
      }
      position.setY(i, this.base[i * 3 + 1] + lift);
    }
    position.needsUpdate = true;
  }
}

function farProfile(): ReturnType<typeof v2> {
  const inner = Array.from(
    { length: FAR_END / FAR_STEP + 1 },
    (_, i) => [R_IN, -i * FAR_STEP] as const,
  );
  const outer = Array.from(
    { length: FAR_END / (FAR_STEP * 4) + 1 },
    (_, i) => [R_OUT, -FAR_END + i * FAR_STEP * 4] as const,
  );
  return v2([...inner, ...outer]);
}

function farTube(window: Window, steps: number): BufferGeometry {
  const tone = rgb('#ffffff', 0.92);
  return sweep(farProfile(), window, {
    steps,
    shade: () => tone,
    uv: (phi, _r, z) => [phi / (Math.PI * 2), z / RING.width],
  });
}

function along(
  build: (z0: number, z1: number) => BufferGeometry,
  from: number,
  to: number,
): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  for (let z = from; z > to; z -= FAR_STEP) parts.push(build(z, Math.max(to, z - FAR_STEP)));
  return parts;
}

function fittings(): BufferGeometry {
  const steel = rgb('#7d8489');
  const grate = rgb('#5d6266');
  const tray = rgb('#9aa1a6');
  const duct = rgb('#c9b27a');
  const parts: BufferGeometry[] = [];
  const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const front = SHIELD.sections.tail[1] - 2;
  const back = -FAR_END - POST_STEP;
  parts.push(
    ...along(
      (a, b) => bar(at(0, WALKWAY.y - 0.04, a), at(0, WALKWAY.y - 0.04, b), 4.8, 0.08, grate),
      front,
      back,
    ),
  );
  [-1, 1].forEach((side) => {
    const x = side * RAIL_X;
    const y = -Math.sqrt(R_IN * R_IN - x * x) + 0.18;
    parts.push(...along((a, b) => bar(at(x, y, a), at(x, y, b), 0.14, 0.16, steel), front, back));
    parts.push(
      ...along(
        (a, b) =>
          bar(
            at(side * 2.45, WALKWAY.y + 0.5, a),
            at(side * 2.45, WALKWAY.y + 0.5, b),
            0.05,
            0.05,
            tray,
          ),
        front,
        back,
      ),
    );
  });
  for (let z = front; z > BACKUP.end - 40; z -= POST_STEP) {
    [-1, 1].forEach((side) => {
      parts.push(
        bar(at(side * 2.45, WALKWAY.y, z), at(side * 2.45, WALKWAY.y + 1.0, z), 0.05, 0.05, tray),
      );
      parts.push(
        bar(at(side * 1.6, WALKWAY.y - 0.08, z), at(side * 1.6, -R_IN + 0.3, z), 0.12, 0.12, steel),
      );
    });
  }
  const trayStart = BACKUP.end;
  [1.0, 1.7, 2.4].forEach((y) => {
    const x = -Math.sqrt(R_IN * R_IN - y * y) + 0.35;
    parts.push(...along((a, b) => bar(at(x, y, a), at(x, y, b), 0.5, 0.06, tray), trayStart, back));
  });
  parts.push(
    ...along(
      (a, b) => rod(at(DUCT.x, DUCT.y, a), at(DUCT.x, DUCT.y, b), DUCT.r, duct, 8),
      trayStart - 6,
      back,
    ),
  );
  return merged(parts);
}

export interface Tunnel {
  readonly root: Group;
  setState(frame: RingFrame, run: RunReading, cut: CutId): void;
  lampZ(index: number): number;
}

function ringInstances(
  context: PartContext,
  geometry: BufferGeometry,
  material: ReturnType<typeof materialOf>,
) {
  const mesh = instancedOf(context, geometry, material, NEAR_COUNT);
  mesh.frustumCulled = false;
  return mesh;
}

export function buildTunnel(
  context: PartContext,
  pieces: Texture,
  uniforms: StreakUniforms,
  farUniforms: StreakUniforms,
): Tunnel {
  const texture = context.tracker.track(tunnelTexture());
  const nearFinish = { ...FINISH.concrete, map: pieces };
  const near = lampLit(
    streaked(materialOf(context, UNDIMMED_GROUP, nearFinish), uniforms, 'near', 6, 0.22),
    'near',
    TAIL_LAMPS,
    SECTION_LOOK,
  );
  const farFinish = { ...FINISH.concrete, map: texture };
  const far = streaked(
    materialOf(context, UNDIMMED_GROUP, farFinish),
    farUniforms,
    'far',
    TUNNEL_LAMP.step,
    FAR_POOL.glow,
    { angle: Math.atan2(TUNNEL_LAMP.y, TUNNEL_LAMP.x), width: FAR_POOL.width },
  );
  const fitFinish = { ...FINISH.machinePaint, color: '#ffffff', vertexColors: true };
  const meshes: Record<'whole' | 'kept', InstancedMesh> = {
    whole: ringInstances(context, ringGeometry('whole', true), near),
    kept: ringInstances(context, ringGeometry('kept', false), near),
  };
  const farKept = meshOf(context, farTube(KEPT, 32), far);
  const farRemoved = meshOf(context, farTube(REMOVED, 18), far);
  const fit = meshOf(context, fittings(), materialOf(context, UNDIMMED_GROUP, fitFinish));
  [farKept, farRemoved, fit].forEach((mesh) => (mesh.frustumCulled = false));
  const benders = [farKept, farRemoved, fit].map((mesh) => new Bender(mesh));
  const root = new Group();
  root.name = 'tunnel';
  root.add(meshes.whole, meshes.kept, farKept, farRemoved, fit);
  const dummy = new Object3D();
  const tint = new Color();
  let lampPhase = 0;

  return {
    root,
    lampZ: (index) => BACKUP.end - lampPhase - TUNNEL_LAMP.step * index,
    setState(frame, run, cut) {
      const counts = { whole: 0, kept: 0 };
      const whole = cut === 'none';
      for (let i = 0; i < NEAR_COUNT; i += 1) {
        const n = frame.newest - i;
        const centre = ringFront(frame, n) - RING.width / 2;
        dummy.position.set(0, 0, centre);
        dummy.updateMatrix();
        const shade = 0.94 + 0.08 * hash(n * 0.7731);
        tint.setRGB(shade, shade, shade * 0.99);
        const target = whole ? 'whole' : 'kept';
        meshes[target].setMatrixAt(counts[target], dummy.matrix);
        meshes[target].setColorAt(counts[target], tint);
        counts[target] += 1;
      }
      (Object.keys(meshes) as (keyof typeof meshes)[]).forEach((id) => {
        const mesh = meshes[id];
        mesh.count = counts[id];
        mesh.visible = counts[id] > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });
      const farFront = ringFront(frame, frame.newest - NEAR_COUNT + 1) - RING.width;
      farKept.position.z = farFront;
      farRemoved.position.z = farFront;
      farRemoved.visible = whole;
      fit.position.z = -(((frame.travel % POST_STEP) + POST_STEP) % POST_STEP);
      lampPhase = ((frame.travel % TUNNEL_LAMP.step) + TUNNEL_LAMP.step) % TUNNEL_LAMP.step;
      farUniforms.uPoolPhase.value = BACKUP.end - lampPhase;
      benders.forEach((bender) => bender.bend(run.distance));
    },
  };
}
