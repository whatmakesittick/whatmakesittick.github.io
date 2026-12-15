import { InstancedMesh, Mesh, Texture } from 'three';
import type { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState, MotorsChoice } from '../../../ids';
import { batteryAt, flightAt } from '../../../model';
import { BOARD_PART_IDS, buildBoard } from './index';

const MAX_DRAW_CALLS = 45;
const MAX_TRIANGLES = 60_000;
const FRAME_S = 1 / 60;
const VIEW_DISTANCE = 4;

function stateAt(phase: number, motors: MotorsChoice = 'all'): AssemblyState {
  return {
    phase,
    playing: false,
    flight: flightAt(phase, 75, motors),
    battery: batteryAt(phase, 75, motors),
    riderKg: 75,
    motors,
    view: { airflow: false, forces: false, centreOfMass: false, labels: true },
  };
}

function build() {
  return runNow(
    buildBoard({
      materials: new MaterialLibrary(),
      textures: null as never,
      tracker: new ResourceTracker(),
      environment: new Texture(),
      invalidate: () => {},
    }),
  );
}

function drawn(root: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  return meshes;
}

function triangles(mesh: Mesh): number {
  const count = mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count;
  const copies = mesh instanceof InstancedMesh ? mesh.count : 1;
  return (count / 3) * copies;
}

describe('board', () => {
  it('stays within the draw call and triangle budgets', () => {
    const meshes = drawn(build().root);
    expect(meshes.length).toBeLessThanOrEqual(MAX_DRAW_CALLS);
    expect(meshes.reduce((sum, mesh) => sum + triangles(mesh), 0)).toBeLessThan(MAX_TRIANGLES);
  });

  it('hangs every label anchor under the board', () => {
    const board = build();
    BOARD_PART_IDS.forEach((id) => {
      let node: Object3D | null = board.anchors[id];
      while (node && node !== board.root) node = node.parent;
      expect(node).toBe(board.root);
    });
  });

  it('asks for frames only while a propeller turns', () => {
    const board = build();
    board.setState(stateAt(0));
    expect(board.update(FRAME_S, VIEW_DISTANCE)).toBe(false);
    board.setState(stateAt(6));
    expect(board.update(FRAME_S, VIEW_DISTANCE)).toBe(true);
    board.setState(stateAt(68));
    expect(board.update(FRAME_S, VIEW_DISTANCE)).toBe(false);
  });
});
