import { afterAll, describe, expect, it } from 'vitest';
import { InstancedMesh, Mesh, Points, Scene } from 'three';
import type { Object3D } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import { createSceneTextures } from '@core/scene/textures';
import type { AssemblyState, MotorsChoice, ViewOptions } from '../../../ids';
import { batteryAt } from '../../../model/battery';
import { CYCLE_SECONDS, flightAt } from '../../../model/flight';
import { buildEffects } from '.';

const FRAME = 1 / 60;
const SETTLE_FRAMES = 600;
const CAMERA_DISTANCE = 10;
const MAX_DRAWS = 20;
const FADE_FRAMES = 60;
const ALL_ON: ViewOptions = { airflow: true, forces: true, centreOfMass: true, labels: true };
const ALL_OFF: ViewOptions = { airflow: false, forces: false, centreOfMass: false, labels: true };

function stateAt(phase: number, view = ALL_ON, motors: MotorsChoice = 'all'): AssemblyState {
  return {
    phase,
    playing: false,
    flight: flightAt(phase, 75, motors),
    battery: batteryAt(phase, 75, motors),
    riderKg: 75,
    motors,
    view,
  };
}

function shown(object: Object3D): boolean {
  let current: Object3D | null = object;
  while (current) {
    if (!current.visible) return false;
    current = current.parent;
  }
  return true;
}

function drawCalls(root: Object3D): number {
  let count = 0;
  root.traverse((object) => {
    if ((object instanceof Mesh || object instanceof Points) && shown(object)) count += 1;
  });
  return count;
}

function settle(update: (delta: number) => boolean): boolean {
  let moving = true;
  for (let frame = 0; frame < SETTLE_FRAMES && moving; frame++) moving = update(FRAME);
  return moving;
}

const materials = new MaterialLibrary();
const textures = createSceneTextures();
const tracker = new ResourceTracker();
const effects = runNow(
  buildEffects({ materials, textures, tracker, environment: textures.dot, invalidate: () => {} }),
);
const scene = new Scene().add(effects.worldRoot, effects.boardRoot);

afterAll(() => {
  effects.dispose();
  tracker.dispose();
  textures.dispose();
  materials.dispose();
});

describe('hoverboard effects', () => {
  it('keeps every overlay within the draw budget and every material in the library', () => {
    effects.setState(stateAt(5));
    effects.update(FRAME, CAMERA_DISTANCE);
    expect(drawCalls(scene)).toBeLessThanOrEqual(MAX_DRAWS);
    scene.traverse((object) => {
      if (object instanceof Mesh || object instanceof Points) {
        expect(materials.groupOf(object.material)).toBeDefined();
      }
    });
  });

  it('hangs each anchor under the object that hides with its overlay', () => {
    effects.setState(stateAt(12));
    expect(shown(effects.anchors.forceArrows)).toBe(true);
    expect(shown(effects.anchors.centreOfMass)).toBe(true);
    expect(shown(effects.anchors.wake)).toBe(true);
    effects.setState(stateAt(12, ALL_OFF));
    for (let frame = 0; frame < FADE_FRAMES; frame++) effects.update(FRAME, CAMERA_DISTANCE);
    expect(shown(effects.anchors.forceArrows)).toBe(false);
    expect(shown(effects.anchors.centreOfMass)).toBe(false);
  });

  it('keeps moving while the downwash blows and rests after spin-down', () => {
    effects.setState(stateAt(30, ALL_ON, 'oneOut'));
    expect(effects.update(FRAME, CAMERA_DISTANCE)).toBe(true);
    effects.setState(stateAt(CYCLE_SECONDS));
    expect(settle((delta) => effects.update(delta, CAMERA_DISTANCE))).toBe(false);
    expect(shown(effects.anchors.wake)).toBe(false);
  });

  it('draws the arrows as instanced shafts and heads', () => {
    effects.setState(stateAt(13, ALL_ON, 'oneOut'));
    const batches: InstancedMesh[] = [];
    effects.boardRoot.traverse((object) => {
      if (object instanceof InstancedMesh) batches.push(object);
    });
    expect(batches.some((mesh) => mesh.count >= 11)).toBe(true);
  });
});
