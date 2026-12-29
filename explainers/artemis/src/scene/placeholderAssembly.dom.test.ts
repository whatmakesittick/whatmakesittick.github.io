import { Scene, Vector3 } from 'three';
import type { Object3D } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import { AREA_SHAPE_IDS, CAMERA_VIEW_IDS, PART_IDS } from '../ids';
import type { AssemblyState, CameraView, PartId, Run } from '../ids';
import {
  FLIGHT,
  KEPT,
  aimedRun,
  chutesAt,
  fireAt,
  mapAt,
  massAt,
  padAt,
  piecesAt,
  placeAt,
  poseAt,
  secondsAt,
  skyAt,
  trailAt,
  wingsAt,
} from '../model';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';

let assembly: Assembly;

function stateAt(
  unit: number,
  view: CameraView = 'pad',
  run: Run = FLIGHT,
  gone = false,
): AssemblyState {
  const seconds = secondsAt(unit, run);
  return {
    view,
    run,
    unit,
    seconds,
    look: 'outside',
    show: { path: false, gone, labels: true },
    seal: 'one',
    engine: null,
    place: placeAt(seconds, run),
    sky: skyAt(seconds, run),
    pose: poseAt(unit, run),
    mass: massAt(seconds, run),
    pieces: piecesAt(unit, run),
    fire: fireAt(unit, run),
    pad: padAt(unit, run),
    chutes: chutesAt(unit, run),
    wings: wingsAt(unit, run),
    trail: trailAt(seconds, run),
    map: view === 'path' ? mapAt(seconds, run) : null,
  };
}

function build(state: AssemblyState): void {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software: true,
    stillness: false,
    earth: { coast: '', cities: '' },
    moon: { color: '', relief: '', lowestKm: 0, highestKm: 0 },
  };
  assembly = runNow(createAssembly(resources, state));
  new Scene().add(assembly.root);
}

function anchor(id: PartId): Object3D {
  const found = assembly.labelAnchors().get(id);
  if (!found) throw new Error(`no anchor for ${id}`);
  return found;
}

function placeOf(id: PartId): Vector3 {
  assembly.root.updateMatrixWorld(true);
  return anchor(id).getWorldPosition(new Vector3());
}

afterEach(() => assembly.dispose());

describe('placeholder assembly', () => {
  it('has every anchor inside its root', () => {
    build(stateAt(0));
    expect([...assembly.labelAnchors().keys()].toSorted()).toEqual([...PART_IDS].toSorted());
    PART_IDS.forEach((id) => {
      let top = anchor(id);
      while (top.parent && top !== assembly.root) top = top.parent;
      expect(top, id).toBe(assembly.root);
    });
  });

  it('has a region for every view and shape', () => {
    build(stateAt(40));
    CAMERA_VIEW_IDS.forEach((id) =>
      AREA_SHAPE_IDS.forEach((shape) => expect(assembly.region(id, shape).isEmpty()).toBe(false)),
    );
  });

  it('takes every state of every run without a wrong number', () => {
    build(stateAt(0));
    [FLIGHT, KEPT, aimedRun(1545), aimedRun(11_545)].forEach((run) => {
      for (let unit = 0; unit <= 100; unit += 4) {
        assembly.setState(stateAt(unit, unit % 8 === 0 ? 'path' : 'climb', run));
        assembly.root.updateMatrixWorld(true);
        assembly.root.traverse(({ matrixWorld }) =>
          expect(matrixWorld.elements.every(Number.isFinite)).toBe(true),
        );
      }
    });
  });

  it('hides the labels of the pieces that have left', () => {
    build(stateAt(20));
    expect(isShown(anchor('boosters'))).toBe(true);
    assembly.setState(stateAt(61, 'orbit'));
    expect(isShown(anchor('boosters'))).toBe(false);
    expect(isShown(anchor('upperStage'))).toBe(false);
    expect(isShown(anchor('cabin'))).toBe(true);
  });

  it('shows the ghosts of the pieces that left, only when asked', () => {
    build(stateAt(50, 'whole', FLIGHT, true));
    expect(isShown(anchor('goneBoosters'))).toBe(true);
    expect(isShown(anchor('goneCore'))).toBe(true);
    expect(isShown(anchor('goneModule'))).toBe(false);
    assembly.setState(stateAt(50, 'whole'));
    expect(isShown(anchor('goneBoosters'))).toBe(false);
  });

  it('moves the Earth, the Moon and Orion onto the map in the path view', () => {
    build(stateAt(68, 'path'));
    expect(placeOf('earth').length()).toBeCloseTo(0, 6);
    expect(placeOf('moon').x).toBeGreaterThan(300);
    expect(isShown(anchor('flownPath'))).toBe(true);
    assembly.setState(stateAt(68, 'moon'));
    expect(placeOf('orion').length()).toBeCloseTo(0, 6);
    expect(isShown(anchor('flownPath'))).toBe(false);
  });

  it('keeps the rocket on its deck before liftoff', () => {
    build(stateAt(5));
    expect(placeOf('engines').y).toBeCloseTo(-47, 6);
    expect(isShown(anchor('launchTower'))).toBe(true);
  });

  it('compiles once and lets go of everything', () => {
    build(stateAt(0));
    const compile = vi.fn();
    assembly.warmUp(compile);
    expect(compile).toHaveBeenCalled();
    expect(assembly.update(0.05, 100)).toBe(false);
    assembly.dispose();
    expect(assembly.root.parent).toBeNull();
  });
});
