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
import { DECK, REGION_BOXES, SETS_OF_VIEW, VESSEL_SCALE } from '../model/layout';
import { readLife } from '../model/life';
import { readPath } from '../model/path';
import { readRace } from '../model/race';
import { toUnits } from '../model/scale';
import type { Assembly } from './assembly';
import { composeStarlink } from './starlinkAssembly';

const SHOW: ViewOptions = { beams: true, lasers: true, net: true, labels: true };
const FRAME_S = 0.05;
const DISTANCE = 40;
const MOST_FRAMES = 200;

let assembly: Assembly;

function stateOn(
  route: RouteId,
  change: Partial<AssemblyState> = {},
  phase = PHASES.up.start + 1,
): AssemblyState {
  const path = readPath(route, change.skySeconds ?? 0);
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
    software: true,
    stillness,
    earth: { coast: '', cities: '' },
  };
  assembly = runNow(composeStarlink(resources, state));
}

function settle(): void {
  for (let frame = 0; frame < MOST_FRAMES; frame += 1)
    if (!assembly.update(FRAME_S, DISTANCE)) return;
}

function anchorOf(id: PartId): Object3D {
  const anchor = assembly.labelAnchors().get(id);
  if (!anchor) throw new Error(`No anchor for ${id}`);
  return anchor;
}

function placeOf(id: PartId): Vector3 {
  return anchorOf(id).getWorldPosition(new Vector3());
}

function expectNear(id: PartId, point: Point | undefined, within = 0.01): void {
  if (!point) throw new Error(`No point for ${id}`);
  expect(placeOf(id).distanceTo(new Vector3(...point))).toBeLessThan(within);
}

function shownSets(): string[] {
  return SET_IDS.filter((id) => assembly.root.getObjectByName(id)?.visible);
}

function shownParts(ids: readonly PartId[]): PartId[] {
  return ids.filter((id) => isShown(anchorOf(id)));
}

afterEach(() => assembly.dispose());

describe('starlink assembly', () => {
  it('has an anchor for every part inside its root', () => {
    build(stateOn('ocean'));
    expect([...assembly.labelAnchors().keys()].sort()).toEqual([...PART_IDS].sort());
    PART_IDS.forEach((id) => {
      let node: Object3D | null = anchorOf(id);
      while (node && node !== assembly.root) node = node.parent;
      expect(node).toBe(assembly.root);
    });
  });

  it('draws the sets of each view', () => {
    build(stateOn('ocean'), true);
    CAMERA_VIEW_IDS.forEach((view) => {
      assembly.setState(stateOn('ocean', { view }));
      const expected = SETS_OF_VIEW[view].filter((id) => id !== 'race');
      expect(shownSets().sort()).toEqual([...expected].sort());
    });
  });

  it('puts the places and the satellites of each route where the path has them', () => {
    build(stateOn('ocean'), true);
    ROUTE_IDS.forEach((route) => {
      const state = stateOn(route);
      assembly.setState(state);
      const { points } = state.path;
      expectNear('station', points.station, 1.2);
      expectNear('london', points.london);
      expectNear('firstSatellite', points.first);
      if (points.last) expectNear('lastSatellite', points.last);
    });
    expect(shownParts(['firstSatellite', 'lastSatellite', 'radio', 'laser', 'cable'])).toEqual([
      'firstSatellite',
      'radio',
      'cable',
    ]);
  });

  it('carries the message from the dish to London', () => {
    build(stateOn('ocean', {}, 2), true);
    expectNear('message', [0, DECK.dishFaceY * VESSEL_SCALE.ocean, 0]);
    const inLondon = stateOn('ocean', {}, 53);
    assembly.setState(inLondon);
    expectNear('message', inLondon.path.points.london, 0.2);
  });

  it('gives the labels of the links to the race and takes them back', () => {
    build(stateOn('ocean'), true);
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
    build(stateOn('ocean'), true);
    const parts: readonly PartId[] = ['radio', 'laser', 'net', 'cable'];
    expect(shownParts(parts)).toEqual(parts);
    const show = { ...SHOW, beams: false, lasers: false, net: false };
    assembly.setState(stateOn('ocean', { show }));
    expect(shownParts(parts)).toEqual(['cable']);
  });

  it('keeps the labels of the deck on the deck', () => {
    build(stateOn('ocean', { view: 'deck' }), true);
    const parts: readonly PartId[] = ['dish', 'antennas', 'waves', 'boat'];
    expect(shownParts(parts)).toEqual(['dish', 'antennas', 'waves']);
    assembly.setState(stateOn('ocean'));
    expect(shownParts(parts)).toEqual(['boat']);
  });

  it('marks the places only where a trip or a race needs them', () => {
    build(stateOn('ocean'), true);
    const places: readonly PartId[] = ['station', 'london', 'newYork'];
    expect(shownParts(places)).toEqual(places);
    assembly.setState(stateOn('ocean', { view: 'globe' }));
    expect(shownParts(places)).toEqual([]);
  });

  it('leaves the deck over a moment and then rests', () => {
    build(stateOn('ocean', { view: 'deck' }));
    expect(assembly.update(FRAME_S, DISTANCE)).toBe(true);
    assembly.setState(stateOn('ocean'));
    expect(assembly.root.getObjectByName('deck')?.visible).toBe(true);
    settle();
    expect(assembly.root.getObjectByName('deck')?.visible).toBe(false);
    expect(assembly.update(FRAME_S, DISTANCE)).toBe(false);
  });

  it('turns the earth between the routes and rests there', () => {
    build(stateOn('ocean'));
    settle();
    const near = stateOn('near');
    assembly.setState(near);
    expect(assembly.update(FRAME_S, DISTANCE)).toBe(true);
    settle();
    expectNear('london', near.path.points.london);
    expectNear('firstSatellite', near.path.points.first);
  });

  it('climbs the ladder over a moment and frames it on the way', () => {
    build(stateOn('ocean', { view: 'ladder' }));
    assembly.setState(stateOn('ocean', { view: 'ladder', heightKm: HEIGHTS.far }));
    expect(assembly.drawnHeightKm()).toBe(HEIGHTS.low);
    expect(assembly.update(FRAME_S, DISTANCE)).toBe(true);
    const onTheWay = assembly.drawnHeightKm();
    expect(onTheWay).toBeGreaterThan(HEIGHTS.low);
    expect(onTheWay).toBeLessThan(HEIGHTS.far);
    expect(assembly.region('ladder', 'wide').max.y).toBeGreaterThan(toUnits(onTheWay));
    settle();
    expect(assembly.drawnHeightKm()).toBe(HEIGHTS.far);
    expectNear('ladderSatellite', [0, toUnits(HEIGHTS.far), 0]);
  });

  it('jumps to every state when nothing should move', () => {
    build(stateOn('ocean', { view: 'ladder' }), true);
    assembly.setState(stateOn('ocean', { view: 'ladder', heightKm: HEIGHTS.middle }));
    expect(assembly.drawnHeightKm()).toBe(HEIGHTS.middle);
    CAMERA_VIEW_IDS.forEach((view) => {
      assembly.setState(stateOn('ocean', { view }));
      expect(assembly.update(FRAME_S, DISTANCE)).toBe(false);
    });
  });

  it('gives every view its region', () => {
    build(stateOn('ocean'), true);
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
    build(stateOn('ocean'), true);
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
