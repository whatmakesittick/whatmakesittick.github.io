import {
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry, InstancedMesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FULL_TURN, lerp } from '@core/math';
import { registered } from '@core/scene/meshes';
import type { AssemblyState, CutId } from '../../../ids';
import { CHAMBERS, CUT, SHIELD } from '../../../model/layout';
import { THEME } from '../../../theme';
import { FINISH } from '../../finishes';
import { instancedOf, materialOf } from '../context';
import type { PartContext } from '../context';
import { SHIELD_FINISH } from './finishes';
import { churned } from './mud';
import type { MudUniforms } from './mud';
import { arc, beam, clip, flat, prism, tint } from './solids';

export const SKIN_IN = SHIELD.outerDiameter / 2 - SHIELD.thickness;
const STEPS = 72;
const WALL = 0.12;
const DOOR = { x: -1.6, top: -3.5 } as const;
const DRAINED_Y = -7.42;
const SLURRY_FRONT = -1.25;
const LEVEL_DIGITS = 2;
const AIR_SHOWN = 0.5;
const FLOW = { marks: 18, speed: 0.03, churn: 0.12, x: 0.04, size: [0.3, 0.7] } as const;
const FLOW_PATH = [
  [6.9, -2.4],
  [3, -1.75],
  [-2, -1.75],
  [-5.8, -2.3],
  [-6.6, -3.3],
  [-6.5, -4.2],
] as const;
const EXCAVATION_Z = [CHAMBERS.submergedWallZ + WALL / 2, SLURRY_FRONT] as const;
const WORKING_Z = [CHAMBERS.bulkheadZ, CHAMBERS.submergedWallZ - WALL / 2] as const;

function section(cut: boolean): Vector2[] {
  if (!cut) return arc(SKIN_IN, 0, FULL_TURN, STEPS);
  const end = FULL_TURN + Math.asin(CUT.floorY / SKIN_IN);
  return [...arc(SKIN_IN, Math.PI / 2, end, STEPS), new Vector2(0, CUT.floorY)];
}

function volume(cut: boolean, level: number, below: boolean, [z0, z1]: readonly number[]) {
  const outline = clip(section(cut), level, below);
  return outline.length > 2 ? [prism(outline, z0, z1)] : [];
}

export interface Pieces {
  kept: BufferGeometry[];
  removed: BufferGeometry[];
}

function halves(
  outline: Vector2[],
  [z0, z1]: readonly number[],
  into: Pieces,
  shade: number,
  door = false,
): void {
  const colour = (p: Vector3, n: Vector3) =>
    [shade, 0, n.z < -0.5 && p.z < z1 - 0.05 ? 0 : 0.95] as const;
  const left = clip(outline, 0, true, 0);
  const kept = door
    ? [clip(left, DOOR.x, true, 0), clip(clip(left, DOOR.x, false, 0), DOOR.top, false)]
    : [left];
  kept.forEach((part) => into.kept.push(tint(prism(part, z0, z1), colour)));
  into.removed.push(tint(prism(clip(outline, 0, false, 0), z0, z1), colour));
}

export function chamberWalls(into: Pieces): void {
  const disc = arc(SKIN_IN, 0, FULL_TURN, STEPS);
  const z = CHAMBERS.submergedWallZ;
  halves(
    clip(disc, CHAMBERS.wallOpeningBelowY, false),
    [z - WALL / 2, z + WALL / 2],
    into,
    0.85,
    true,
  );
  halves(disc, [CHAMBERS.bulkheadZ - 0.16, CHAMBERS.bulkheadZ], into, 0.8);
  for (let k = 0; k < 12; k += 1) {
    const angle = (k + 0.5) * (FULL_TURN / 12);
    const dir = new Vector3(Math.cos(angle), Math.sin(angle), 0);
    const rib = beam(
      dir.clone().multiplyScalar(3.4).setZ(-4.86),
      dir
        .clone()
        .multiplyScalar(SKIN_IN - 0.05)
        .setZ(-4.86),
      0.14,
      0.5,
    );
    (dir.x < 0 ? into.kept : into.removed).push(tint(rib, flat(0.7, 0, 0)));
  }
}

function tube(points: readonly (readonly number[])[], radius: number): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
  return new TubeGeometry(curve, 28, radius, 8);
}

export function chamberPlant(): BufferGeometry[] {
  return [
    tube(
      [
        [-1.6, 2.6, -7.4],
        [-1.6, 5.6, -5.6],
        [-1.6, 6.4, -4],
        [-1.6, 6.4, -2.6],
        [-1.6, 5.6, -1.95],
      ],
      0.25,
    ),
    tube(
      [
        [-1.2, -6.5, -3.9],
        [-1.2, -6.5, -5],
        [-1.6, -5.8, -6.4],
        [-2.2, -5.4, -7.4],
      ],
      0.25,
    ),
    beam(new Vector3(-1.2, -6.55, -3.3), new Vector3(-1.2, -6.55, -4.5), 1.3, 0.8),
    beam(new Vector3(-1.2, -6.0, -3.35), new Vector3(-1.2, -6.4, -4.1), 0.9, 0.18),
    new CylinderGeometry(1, 1, 2.4, 24).rotateX(Math.PI / 2).translate(-4.2, 3.4, -5.95),
  ];
}

export interface Slurry {
  readonly root: Group;
  readonly anchors: { slurryChamber: Object3D; airCushion: Object3D };
  setState(state: AssemblyState): void;
  dispose(): void;
}

function levels(fill: number): [number, number] {
  const excavation = lerp(DRAINED_Y, SKIN_IN + 0.1, fill);
  return [excavation, Math.min(CHAMBERS.slurryLevelY, excavation)];
}

function flowMarks(context: PartContext): InstancedMesh {
  const material = registered(
    context,
    'slurryChamber',
    new MeshBasicMaterial({ color: THEME.feedFlow }),
  );
  const [radius, height] = FLOW.size;
  const cone = new ConeGeometry(radius, height, 3).rotateX(Math.PI / 2).scale(1, 0.35, 1);
  return instancedOf(context, cone, material, FLOW.marks);
}

export function buildSlurry(context: PartContext, uniforms: MudUniforms): Slurry {
  const slurry = new Mesh(
    undefined,
    churned(materialOf(context, 'slurryChamber', FINISH.slurry), uniforms),
  );
  const air = new Mesh(undefined, materialOf(context, 'airCushion', SHIELD_FINISH.air));
  const marks = flowMarks(context);
  const path = new CatmullRomCurve3(FLOW_PATH.map(([y, z]) => new Vector3(FLOW.x, y, z)));
  const slurryChamber = new Object3D();
  slurryChamber.position.set(0, -2.5, -2.4);
  const airCushion = new Object3D();
  airCushion.position.set(0, 3.6, -3.9);
  const dummy = new Object3D();
  let key = '';

  function rebuild(cut: CutId, fill: number): void {
    const [excavation, working] = levels(fill);
    const next = `${excavation.toFixed(LEVEL_DIGITS)}|${working.toFixed(LEVEL_DIGITS)}|${cut}`;
    if (next === key) return;
    key = next;
    const open = cut !== 'none';
    const swap = (mesh: Mesh, parts: BufferGeometry[]) => {
      mesh.geometry.dispose();
      mesh.geometry =
        (parts.length > 0 ? mergeGeometries(parts) : null) ?? new ConeGeometry(0, 0, 3);
      parts.forEach((part) => part.dispose());
    };
    swap(slurry, [
      ...volume(open, excavation, true, EXCAVATION_Z),
      ...volume(open, working, true, WORKING_Z),
    ]);
    swap(air, [
      ...volume(open, excavation, false, EXCAVATION_Z),
      ...volume(open, working, false, WORKING_Z),
    ]);
    airCushion.position.y = Math.max(working + 1.6, 3.6);
    air.visible = fill > AIR_SHOWN;
  }

  function placeMarks(state: AssemblyState): void {
    marks.visible = state.view.flow && state.run.pressure.chamberFill > 0.5;
    if (!marks.visible) return;
    for (let i = 0; i < FLOW.marks; i += 1) {
      const share = (i / FLOW.marks + state.phase * FLOW.speed) % 1;
      dummy.position.copy(path.getPointAt(share));
      dummy.lookAt(path.getPointAt(Math.min(share + 0.01, 1)).add(new Vector3(0, 0, 1e-4)));
      dummy.updateMatrix();
      marks.setMatrixAt(i, dummy.matrix);
    }
    marks.instanceMatrix.needsUpdate = true;
  }

  const root = new Group();
  root.add(slurry, air, marks, slurryChamber, airCushion);
  return {
    root,
    anchors: { slurryChamber, airCushion },
    setState(state) {
      rebuild(state.cut, state.run.pressure.chamberFill);
      placeMarks(state);
      uniforms.uFlow.value = state.phase * FLOW.churn;
    },
    dispose() {
      slurry.geometry.dispose();
      air.geometry.dispose();
    },
  };
}
