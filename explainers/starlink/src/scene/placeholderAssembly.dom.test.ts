import { Scene, Vector3 } from 'three';
import type { Object3D } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import { AREA_SHAPE_IDS, CAMERA_VIEW_IDS, PART_IDS, ROUTE_IDS, SET_IDS } from '../ids';
import type { AssemblyState, PartId, Point, RouteId, StageId, ViewOptions } from '../ids';
import { PHASES, STAGES, readMessage } from '../model/clock';
import { HEIGHTS } from '../model/coverage';
import { REGION_BOXES, SETS_OF_VIEW } from '../model/layout';
import { readLife } from '../model/life';
import { readPath } from '../model/path';
import { readRace } from '../model/race';
import { toUnits } from '../model/scale';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';

const SHOW: ViewOptions = { beams: true, lasers: true, net: true, labels: true };
const FRAME_S = 0.05;
const DISTANCE = 40;

let assembly: Assembly;

function stateOn(
  route: RouteId,
  change: Partial<AssemblyState> = {},
  phase = PHASES.up.start,
): AssemblyState {
  const path = readPath(route, 0);
  return {
    view: route === 'near' ? 'near' : 'route',
    show: SHOW,
    route,
    skySeconds: 0,
    path,
    message: readMessage(path, phase),
    aimDeg: 90 - path.elevationDeg,
    antennas: 'many',
    heightKm: HEIGHTS.low,
    net: 'all',
    latitude: 40,
    race: null,
    life: null,
    ...change,
  };
}

function build(state: AssemblyState, stillness = false): void {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software: false,
    stillness,
    earth: { coast: '', cities: '' },
  };
  assembly = runNow(createAssembly(resources, state));
}

function anchorOf(id: PartId): Object3D {
  const anchor = assembly.labelAnchors().get(id);
  if (!anchor) throw new Error(`No anchor for ${id}`);
  return anchor;
}

function expectAt(id: PartId, point: Point | undefined): void {
  if (!point) throw new Error(`No point for ${id}`);
  const place = anchorOf(id).getWorldPosition(new Vector3());
  expect(place.distanceTo(new Vector3(...point))).toBeCloseTo(0);
}

function shownSets(): string[] {
  return SET_IDS.filter((id) => assembly.root.getObjectByName(id)?.visible);
}

function shownParts(ids: readonly PartId[]): PartId[] {
  return ids.filter((id) => isShown(anchorOf(id)));
}

afterEach(() => assembly.dispose());

describe('placeholder assembly', () => {
  it('has an anchor for every part and a group for every set', () => {
    build(stateOn('ocean'));
    expect([...assembly.labelAnchors().keys()].sort()).toEqual([...PART_IDS].sort());
    PART_IDS.forEach((id) => {
      let node: Object3D | null = anchorOf(id);
      while (node && node !== assembly.root) node = node.parent;
      expect(node).toBe(assembly.root);
    });
    expect(assembly.root.children.map(({ name }) => name)).toEqual([...SET_IDS]);
  });

  it('draws the sets of each view', () => {
    build(stateOn('ocean'));
    CAMERA_VIEW_IDS.forEach((view) => {
      assembly.setState(stateOn('ocean', { view }));
      const expected = SETS_OF_VIEW[view].filter((id) => id !== 'race');
      expect(shownSets().sort()).toEqual([...expected].sort());
    });
  });

  it('turns the earth under the boat of each route', () => {
    build(stateOn('ocean'));
    ROUTE_IDS.forEach((route) => {
      const state = stateOn(route);
      assembly.setState(state);
      expectAt('station', state.path.points.station);
      expectAt('london', state.path.points.london);
      expectAt('firstSatellite', state.path.points.first);
    });
    expect(shownParts(['firstSatellite', 'lastSatellite', 'radio', 'laser', 'cable'])).toEqual([
      'firstSatellite',
      'radio',
      'cable',
    ]);
  });

  it('carries the message along its leg', () => {
    build(stateOn('ocean'));
    expectAt('message', stateOn('ocean').path.points.boat);
    const inLondon = stateOn('ocean', {}, 53);
    assembly.setState(inLondon);
    expectAt('message', inLondon.path.points.london);
  });

  it('gives the labels of the links to the race and takes them back', () => {
    build(stateOn('ocean'));
    const home = anchorOf('laser').parent;
    assembly.setState(stateOn('ocean', { view: 'atlantic', race: readRace('long', 60) }));
    const labels: readonly PartId[] = ['laser', 'cable', 'newYork', 'london', 'message'];
    expect(shownParts(labels)).toEqual(['laser', 'cable', 'newYork', 'london']);
    assembly.setState(stateOn('ocean', { race: readRace('middle', 60) }));
    expect(shownParts(['boat', 'station', 'laser', 'cable'])).toHaveLength(4);
    assembly.setState(stateOn('ocean'));
    expect(anchorOf('laser').parent).toBe(home);
  });

  it('hides what the toggles turn off', () => {
    build(stateOn('ocean'));
    const parts: readonly PartId[] = ['radio', 'laser', 'net', 'cable'];
    expect(shownParts(parts)).toEqual(parts);
    const show = { ...SHOW, beams: false, lasers: false, net: false };
    assembly.setState(stateOn('ocean', { show }));
    expect(shownParts(parts)).toEqual(['cable']);
  });

  it('climbs the ladder over a moment and frames it on the way', () => {
    build(stateOn('ocean', { view: 'ladder' }));
    expect(assembly.update(FRAME_S, DISTANCE)).toBe(false);
    assembly.setState(stateOn('ocean', { view: 'ladder', heightKm: HEIGHTS.far }));
    expect(assembly.drawnHeightKm()).toBe(HEIGHTS.low);
    expect(assembly.update(FRAME_S, DISTANCE)).toBe(true);
    const onTheWay = assembly.drawnHeightKm();
    expect(onTheWay).toBeGreaterThan(HEIGHTS.low);
    expect(onTheWay).toBeLessThan(HEIGHTS.far);
    expect(assembly.region('ladder', 'wide').max.y).toBeGreaterThan(toUnits(onTheWay));
    while (assembly.update(FRAME_S, DISTANCE));
    expect(assembly.drawnHeightKm()).toBe(HEIGHTS.far);
    expectAt('ladderSatellite', [0, toUnits(HEIGHTS.far), 0]);
  });

  it('jumps to the height when nothing should move', () => {
    build(stateOn('ocean', { view: 'ladder' }), true);
    assembly.setState(stateOn('ocean', { view: 'ladder', heightKm: HEIGHTS.middle }));
    expect(assembly.drawnHeightKm()).toBe(HEIGHTS.middle);
    expect(assembly.update(FRAME_S, DISTANCE)).toBe(false);
  });

  it('gives every view its region', () => {
    build(stateOn('ocean'));
    AREA_SHAPE_IDS.forEach((shape) =>
      CAMERA_VIEW_IDS.forEach((id) => expect(assembly.region(id, shape).isEmpty()).toBe(false)),
    );
    const [low, high] = REGION_BOXES.tall.deck.y;
    expect(assembly.region('deck', 'tall').min.y).toBe(low);
    expect(assembly.region('deck', 'tall').max.y).toBe(high);
  });

  it('shows the parts of each stage of a life', () => {
    const lifeParts: readonly PartId[] = ['stack', 'engine', 'wings', 'debris', 'glow'];
    const expected: Readonly<Record<StageId, readonly PartId[]>> = {
      launch: ['stack'],
      climb: ['engine', 'wings'],
      work: ['engine', 'wings'],
      dodge: ['engine', 'wings', 'debris'],
      fall: ['engine', 'wings', 'glow'],
    };
    build(stateOn('ocean'));
    Object.entries(expected).forEach(([stage, parts]) => {
      const life = readLife(STAGES[stage as StageId].still);
      assembly.setState(stateOn('ocean', { view: 'craft', life }));
      expect(shownParts(lifeParts)).toEqual(parts);
    });
  });

  it('compiles what is hidden and leaves the scene when disposed', () => {
    build(stateOn('ocean'));
    const compile = vi.fn();
    assembly.warmUp(compile);
    expect(compile).toHaveBeenCalled();
    const scene = new Scene().add(assembly.root);
    assembly.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
