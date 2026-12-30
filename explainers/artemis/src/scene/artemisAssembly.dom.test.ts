import { Mesh, Scene, Vector3 } from 'three';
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
import type { Assembly } from './assembly';
import { composeArtemis } from './artemisAssembly';

const FRAME = 0.05;
const DISTANCE = 100;

let assembly: Assembly;

type Extra = Partial<Pick<AssemblyState, 'look' | 'seal' | 'engine'>> & {
  readonly run?: Run;
  readonly gone?: boolean;
  readonly path?: boolean;
};

function stateAt(unit: number, view: CameraView = 'pad', extra: Extra = {}): AssemblyState {
  const { run = FLIGHT, gone = false, path = false, ...rest } = extra;
  const seconds = secondsAt(unit, run);
  return {
    view,
    run,
    unit,
    seconds,
    look: 'outside',
    show: { path, gone, labels: true },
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
    ...rest,
  };
}

function build(state: AssemblyState, stillness = false, software = false, warm = true): void {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software,
    stillness,
    earth: { coast: '', cities: '' },
    moon: { color: '', relief: '', lowestKm: 0, highestKm: 0 },
  };
  assembly = runNow(composeArtemis(resources, state));
  new Scene().add(assembly.root);
  if (warm) warmUpAtOnce();
}

function warmUpAtOnce(compile: () => void = () => undefined): void {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  assembly.warmUp(compile);
  clock.mockRestore();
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

function named(name: string): Object3D {
  const found = assembly.root.getObjectByName(name);
  if (!found) throw new Error(`nothing is called ${name}`);
  return found;
}

function shownMeshes(): number {
  let count = 0;
  assembly.root.traverse((object) => {
    if (object instanceof Mesh && isShown(object)) count += 1;
  });
  return count;
}

async function settle(): Promise<void> {
  await Promise.resolve();
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  assembly.update(FRAME, DISTANCE);
}

function framesUntilStill(): number {
  for (let frame = 1; frame < 100; frame += 1) if (!assembly.update(FRAME, DISTANCE)) return frame;
  return Infinity;
}

afterEach(() => {
  assembly.dispose();
  vi.unstubAllGlobals();
});

describe('the Artemis scene', () => {
  it('has every anchor inside its root', () => {
    build(stateAt(0));
    expect([...assembly.labelAnchors().keys()].toSorted()).toEqual([...PART_IDS].toSorted());
    PART_IDS.forEach((id) => {
      let top = anchor(id);
      while (top.parent && top !== assembly.root) top = top.parent;
      expect(top, id).toBe(assembly.root);
    });
  });

  it('adds what is hidden only once it shows or the page is idle', () => {
    build(stateAt(8), false, false, false);
    const isIn = (name: string) => assembly.root.getObjectByName(name) !== undefined;
    expect(['pad', 'smoke'].every(isIn)).toBe(true);
    expect(['ghosts', 'map', 'heat', 'sea', 'fitting'].some(isIn)).toBe(false);
    assembly.setState(stateAt(8, 'fitting', { gone: true }));
    expect(['ghosts', 'fitting'].every(isIn)).toBe(true);
    expect(isIn('sea')).toBe(false);
    warmUpAtOnce();
    expect(['map', 'heat', 'sea'].every(isIn)).toBe(true);
  });

  it('draws the Moon as soon as its pictures arrive', async () => {
    vi.stubGlobal('createImageBitmap', async () => ({ close: vi.fn() }));
    build(stateAt(70, 'moon'), true, false, false);
    expect(assembly.update(FRAME, DISTANCE)).toBe(true);
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(assembly.update(FRAME, DISTANCE)).toBe(true);
    expect(assembly.update(FRAME, DISTANCE)).toBe(false);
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
        const view = unit % 8 === 0 ? 'path' : 'climb';
        assembly.setState(stateAt(unit, view, { run, gone: true, path: true, look: 'cut' }));
        assembly.root.updateMatrixWorld(true);
        assembly.root.traverse(({ matrixWorld, name }) =>
          expect(matrixWorld.elements.every(Number.isFinite), name).toBe(true),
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
    build(stateAt(50, 'whole', { gone: true }));
    expect(isShown(anchor('goneBoosters'))).toBe(true);
    expect(isShown(anchor('goneCore'))).toBe(true);
    expect(isShown(anchor('goneModule'))).toBe(false);
    assembly.setState(stateAt(50, 'whole'));
    expect(isShown(anchor('goneBoosters'))).toBe(false);
  });

  it('stands the ghost rocket on the sea behind the capsule', () => {
    build(stateAt(99.8, 'standing', { gone: true }));
    const [core, tower] = [placeOf('goneCore'), placeOf('goneTower')];
    expect(core.z).toBeLessThan(-15);
    expect(tower.y).toBeGreaterThan(core.y + 50);
    expect(isShown(named('pad'))).toBe(false);
  });

  it('hides the ghosts under the parachutes', () => {
    build(stateAt(92, 'whole', { gone: true }), true);
    expect(isShown(named('ghosts'))).toBe(true);
    assembly.setState(stateAt(96, 'chutes', { gone: true }));
    expect(isShown(named('ghosts'))).toBe(false);
    assembly.setState(stateAt(99.8, 'standing', { gone: true }));
    expect(isShown(named('ghosts'))).toBe(true);
  });

  it('draws the flight path only where it is clean', () => {
    build(stateAt(50, 'upper', { path: true }));
    const isDrawn = (unit: number, view: CameraView) => {
      assembly.setState(stateAt(unit, view, { path: true }));
      return isShown(named('trail'));
    };
    expect(isDrawn(8, 'pad')).toBe(false);
    expect(isDrawn(62, 'orbit')).toBe(true);
    expect(isDrawn(72, 'moon')).toBe(false);
    expect(isDrawn(80, 'orbit')).toBe(true);
    [88, 93.5, 95, 97, 99.5].forEach((unit) =>
      expect(isDrawn(unit, 'chutes'), `${unit}`).toBe(false),
    );
  });

  it('shows propellant in the open boosters until they burn out', () => {
    build(stateAt(26.5, 'booster', { look: 'cut' }), true);
    expect(isShown(anchor('propellant'))).toBe(true);
    const full = shownMeshes();
    assembly.setState(stateAt(28.5, 'booster', { look: 'cut' }));
    expect(shownMeshes()).toBe(full - 2);
  });

  it('turns Orion slowly before the capsule leaves, and turns the capsule back', () => {
    build(stateAt(77.9, 'orbit'));
    const turnOf = (unit: number, name: string) => {
      assembly.setState(stateAt(unit, 'orbit'));
      return named(name).rotation.y;
    };
    expect(turnOf(78, 'cabin')).toBe(0);
    let last = 0;
    for (let unit = 78; unit <= 82; unit += 0.05) {
      const turn = turnOf(unit, 'cabin');
      expect(turn - last).toBeLessThan(0.02);
      last = turn;
    }
    expect(last).toBeCloseTo(Math.PI / 4, 3);
    expect(turnOf(88, 'cabin')).toBeCloseTo(0, 6);
  });

  it('lets go of Moon pictures that arrive after the end', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', async () => ({ close }));
    build(stateAt(0));
    assembly.dispose();
    await settle();
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('moves the Earth, the Moon and Orion onto the map in the path view', () => {
    build(stateAt(68, 'path'));
    expect(placeOf('earth').length()).toBeCloseTo(0, 6);
    expect(placeOf('moon').x).toBeGreaterThan(300);
    expect(isShown(anchor('flownPath'))).toBe(true);
    expect(isShown(named('vehicle'))).toBe(false);
    assembly.setState(stateAt(68, 'moon'));
    expect(placeOf('orion').length()).toBeLessThan(4);
    expect(isShown(anchor('flownPath'))).toBe(false);
  });

  it('keeps the rocket on its deck before liftoff', () => {
    build(stateAt(5));
    expect(placeOf('engines').y).toBeCloseTo(-47.4, 1);
    expect(isShown(anchor('launchTower'))).toBe(true);
  });

  it('opens the rocket and keeps the vapour on the pad moving', async () => {
    build(stateAt(3));
    await settle();
    const closed = shownMeshes();
    assembly.setState(stateAt(3, 'core', { look: 'cut' }));
    expect(framesUntilStill()).toBe(Infinity);
    expect(shownMeshes()).toBeGreaterThan(closed);
  });

  it('jumps and rests when the reader wants less motion', async () => {
    build(stateAt(3), true);
    await settle();
    const closed = shownMeshes();
    assembly.setState(stateAt(3, 'core', { look: 'cut' }));
    expect(shownMeshes()).toBeGreaterThan(closed);
    expect(assembly.update(FRAME, DISTANCE)).toBe(false);
    assembly.setState(stateAt(72, 'path', { run: aimedRun(1545) }));
    expect(assembly.update(FRAME, DISTANCE)).toBe(false);
  });

  it('eases and then rests on a device without a graphics chip', async () => {
    build(stateAt(3), false, true);
    await settle();
    assembly.setState(stateAt(3, 'core', { look: 'cut' }));
    expect(framesUntilStill()).toBe(8);
    assembly.setState(stateAt(3, 'fitting'));
    assembly.setState(stateAt(3, 'fitting', { seal: 'two' }));
    expect(framesUntilStill()).toBeGreaterThan(7);
    assembly.setState(stateAt(72, 'path'));
    assembly.setState(stateAt(72, 'path', { run: aimedRun(1545) }));
    expect(framesUntilStill()).toBe(6);
  });

  it('shows the second ring only with two seals', () => {
    build(stateAt(3, 'fitting'), true);
    const one = shownMeshes();
    assembly.setState(stateAt(3, 'fitting', { seal: 'two' }));
    expect(shownMeshes()).toBe(one + 1);
  });

  it('compiles once and lets go of everything', () => {
    build(stateAt(0), false, false, false);
    const compile = vi.fn();
    warmUpAtOnce(compile);
    const { length } = compile.mock.calls;
    expect(length).toBeGreaterThan(10);
    warmUpAtOnce(compile);
    expect(compile).toHaveBeenCalledTimes(length);
    assembly.dispose();
    expect(assembly.root.parent).toBeNull();
  });
});
