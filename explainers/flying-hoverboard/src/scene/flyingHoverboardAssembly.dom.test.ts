import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Mesh, Vector3 } from 'three';
import type { Object3D } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { createSceneTextures } from '@core/scene/textures';
import { ANCHOR_IDS, PART_IDS, REGION_IDS } from '../ids';
import type { AssemblyState, MotorsChoice } from '../ids';
import { CYCLE_SECONDS, batteryAt, flightAt } from '../model';
import { createFlyingHoverboardAssembly } from './flyingHoverboardAssembly';

const FRAME = 1 / 60;
const SETTLE_FRAMES = 600;
const CAMERA_DISTANCE = 10;
const VIEW = { airflow: true, forces: true, centreOfMass: true, labels: true };

function stateAt(phase: number, motors: MotorsChoice = 'all'): AssemblyState {
  return {
    phase,
    playing: false,
    flight: flightAt(phase, 75, motors),
    battery: batteryAt(phase, 75, motors),
    riderKg: 75,
    motors,
    view: VIEW,
  };
}

function isUnder(object: Object3D, root: Object3D): boolean {
  let current: Object3D | null = object;
  while (current) {
    if (current === root) return true;
    current = current.parent;
  }
  return false;
}

const materials = new MaterialLibrary();
const textures = createSceneTextures();
const assembly = runNow(createFlyingHoverboardAssembly({ materials, textures }, stateAt(6)));

beforeAll(() => vi.dynamicImportSettled());

afterAll(() => {
  assembly.dispose();
  textures.dispose();
  materials.dispose();
});

describe('flying hoverboard assembly', () => {
  it('anchors every part, anchor and region inside the scene', () => {
    PART_IDS.forEach((id) =>
      expect(isUnder(assembly.labelAnchors().get(id)!, assembly.root)).toBe(true),
    );
    ANCHOR_IDS.forEach((id) => expect(isUnder(assembly.anchor(id), assembly.root)).toBe(true));
    REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
  });

  it('gives every mesh a material from the library', () => {
    assembly.root.traverse((object) => {
      if (object instanceof Mesh) expect(materials.groupOf(object.material)).toBeDefined();
    });
  });

  it('carries the board, its anchors and its region down the gorge', () => {
    [0, 13, 37, 53.5, CYCLE_SECONDS].forEach((phase) => {
      const state = stateAt(phase, 'oneOut');
      assembly.setState(state);
      const centre = new Vector3(...state.flight.position);
      expect(assembly.anchor('board').position.distanceTo(centre)).toBeLessThan(1e-6);
      expect(assembly.region('board').containsPoint(centre)).toBe(true);
      expect(assembly.chaseTarget().position).toEqual(state.flight.position);
    });
  });

  it('moves on its own while the propellers turn and comes to rest after spin-down', () => {
    assembly.setState(stateAt(13));
    expect(assembly.update(FRAME, CAMERA_DISTANCE)).toBe(true);
    assembly.setState(stateAt(CYCLE_SECONDS));
    let moving = true;
    for (let frame = 0; frame < SETTLE_FRAMES && moving; frame += 1) {
      moving = assembly.update(FRAME, CAMERA_DISTANCE);
    }
    expect(moving).toBe(false);
  });
});
