import { Scene, Vector3 } from 'three';
import type { Mesh, Object3D, ShaderMaterial } from 'three';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import type { GroundReading, GroundView, Inputs, PartId } from '../../ids';
import { OPENING, assemblyStateOf } from '../../model';
import type { StraitGrid } from '../geometry/straitData';
import { azel } from '../stage';
import { loadStrait } from '../worlds';
import type { GroundWorld, WorldResources } from '../worlds';
import { composeGround } from '.';
import { GLASSES_S, SKY_MAP } from './constants';

const PARTS: readonly PartId[] = [
  'lighthouse',
  'morocco',
  'spain',
  'glow',
  'groundSun',
  'venus',
  'mercury',
  'jupiter',
  'saturn',
  'sirius',
  'crescents',
];
const HORIZON: Inputs = { ...OPENING, sight: 'ground', preset: 'ground' };
const FLOOR: Inputs = { ...HORIZON, gaze: 'floor' };
const GLASSES: Inputs = { ...HORIZON, view: { ...OPENING.view, glasses: true } };
const LOOKS = [HORIZON, FLOOR, GLASSES];
const UNITS = [0, 5, 22, 33, 39.5, 41.5, 50, 58.5, 61, 75, 95, 100];
const FRAME_S = 0.05;
const MOST_TRIANGLES = 140_000;
const EYE = new Vector3(0, 14, 0);

const renderer = { render: vi.fn(), getRenderTarget: () => null, setRenderTarget: vi.fn() };
const lively = { software: false, small: false, stillness: false };

let strait: StraitGrid;
let world: GroundWorld;
let scene: Scene;

function stateAt(inputs: Inputs, unit: number): [GroundReading, GroundView] {
  const { ground, view } = assemblyStateOf(inputs, unit);
  if (!ground || (view !== 'horizon' && view !== 'floor')) throw new Error('not on the ground');
  return [ground, view];
}

function open(kind: Partial<WorldResources> = {}, inputs = HORIZON, unit = 26): GroundWorld {
  const resources = {
    renderer,
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    ...lively,
    ...kind,
  };
  world = runNow(composeGround(resources, ...stateAt(inputs, unit), strait));
  scene = new Scene().add(world.root);
  return world;
}

const part = (name: string) => world.root.getObjectByName(name) as Mesh;
const uniforms = () => (part('dome').material as ShaderMaterial).uniforms;
const drawFrame = () => (part('dome').onBeforeRender as () => void)();

function snapshot(): string {
  const lights = part('lights').geometry.attributes;
  const values = Object.entries(uniforms()).filter(([name]) => !/^u(Sky|Around|Noise)$/.test(name));
  const anchors = [...world.labelAnchors()].map(([id, { position }]) => [id, position.toArray()]);
  const dots = Object.values(lights).map(({ array }) => [...array]);
  return JSON.stringify([values, anchors, dots]);
}

function directionOf(anchor: Object3D | undefined): Vector3 {
  if (!anchor) throw new Error('no such anchor');
  return anchor.getWorldPosition(new Vector3()).sub(EYE).normalize();
}

beforeAll(async () => {
  strait = await loadStrait();
});

beforeEach(() => vi.clearAllMocks());

afterEach(() => world.dispose());

describe('the ground world', () => {
  it('has one anchor for every part, inside its root', () => {
    open();
    expect([...world.labelAnchors().keys()].toSorted()).toEqual([...PARTS].toSorted());
    world.labelAnchors().forEach((anchor, id) => {
      expect(world.root.getObjectById(anchor.id), id).toBe(anchor);
    });
  });

  it('puts the label of the Sun and of the planets where they stand in the sky', () => {
    open({}, HORIZON, 50);
    const [{ look, bodies }] = stateAt(HORIZON, 50);
    world.root.updateMatrixWorld(true);
    const anchors = world.labelAnchors();
    const venus = bodies.find(({ id }) => id === 'venus');
    if (!venus) throw new Error('no Venus');
    const sun = azel(look.azimuthDeg, look.altitudeDeg);
    expect(directionOf(anchors.get('groundSun')).angleTo(sun)).toBeLessThan(0.04);
    const seen = azel(venus.azimuthDeg, venus.altitudeDeg);
    expect(directionOf(anchors.get('venus')).angleTo(seen)).toBeLessThan(1e-6);
  });

  it('points at the last light of the Sun, also behind the glasses', () => {
    open({}, { ...HORIZON, view: { ...HORIZON.view, glasses: true } }, 39);
    world.root.updateMatrixWorld(true);
    const label = world.labelAnchors().get('groundSun')!;
    expect(isShown(label)).toBe(true);
    const pointsUp = (unit: number) => {
      const [reading, view] = stateAt(HORIZON, unit);
      world.setState(reading, view);
      world.root.updateMatrixWorld(true);
      const { azimuthDeg, altitudeDeg } = reading.look;
      return directionOf(label).y > azel(azimuthDeg, altitudeDeg).y;
    };
    expect([39, 60].map(pointsUp)).toEqual([false, true]);
  });

  it('shows the same picture for the same state, whatever came before', () => {
    open({ stillness: true });
    const states = LOOKS.flatMap((inputs) => UNITS.map((unit) => stateAt(inputs, unit)));
    const show = (state: (typeof states)[number]) => {
      world.setState(...state);
      return snapshot();
    };
    const forwards = states.map(show);
    const backwards = states.toReversed().map(show).toReversed();
    expect(backwards).toEqual(forwards);
    expect(new Set(forwards).size).toBe(states.length);
    expect(forwards.join()).not.toContain('null');
  });

  it('draws the maps of the sky once for each state', () => {
    open();
    drawFrame();
    const passes = renderer.render.mock.calls.length;
    expect(passes).toBe(2);
    expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(null);
    world.update(FRAME_S, 1);
    drawFrame();
    expect(renderer.render).toHaveBeenCalledTimes(passes);
    world.setState(...stateAt(HORIZON, 27));
    drawFrame();
    expect(renderer.render).toHaveBeenCalledTimes(2 * passes);
  });

  it('puts the glasses on step by step and hides the land behind them', () => {
    open();
    world.setState(...stateAt(GLASSES, 26));
    expect(uniforms().uGlasses.value).toBe(0);
    world.update(GLASSES_S / 2, 1);
    expect(uniforms().uGlasses.value).toBeCloseTo(0.5);
    expect(part('outside').visible).toBe(true);
    world.update(GLASSES_S, 1);
    expect(uniforms().uGlasses.value).toBe(1);
    expect(part('outside').visible).toBe(false);
  });

  it('keeps moving, but rests when the reader wants stillness', () => {
    open();
    expect(world.update(FRAME_S, 1)).toBe(true);
    world.dispose();
    open({ stillness: true });
    world.setState(...stateAt(GLASSES, 26));
    expect(uniforms().uGlasses.value).toBe(1);
    expect(world.update(FRAME_S, 1)).toBe(false);
  });

  it('rests behind the glasses, where nothing moves', () => {
    open();
    world.setState(...stateAt(GLASSES, 26));
    expect(world.update(GLASSES_S * 2, 1)).toBe(true);
    expect(world.update(FRAME_S, 1)).toBe(false);
    world.setState(...stateAt(HORIZON, 26));
    expect(world.update(FRAME_S, 1)).toBe(true);
  });

  it('asks a slow machine for frames only while the glasses move', () => {
    open({ software: true });
    expect(world.update(FRAME_S, 1)).toBe(false);
    world.setState(...stateAt(GLASSES, 26));
    expect(world.update(GLASSES_S / 2, 1)).toBe(true);
    world.update(GLASSES_S, 1);
    expect(world.update(FRAME_S, 1)).toBe(false);
  });

  it('draws smaller maps on a slow machine', () => {
    open();
    expect(uniforms().uSkyRows.value.x).toBe(SKY_MAP.full.columns);
    world.dispose();
    open({ software: true });
    expect(uniforms().uSkyRows.value.x).toBe(SKY_MAP.software.columns);
  });

  it('stays inside the budget of triangles, with less on a small screen', () => {
    const triangles = () => {
      let count = 0;
      world.root.traverse((object) => {
        const { geometry, isMesh } = object as Mesh;
        if (isMesh) count += (geometry.index ?? geometry.attributes.position).count / 3;
      });
      return count;
    };
    open();
    const full = triangles();
    world.dispose();
    open({ small: true });
    expect(full).toBeLessThan(MOST_TRIANGLES);
    expect(triangles()).toBeLessThan(full * 0.8);
  });

  it('compiles every object, the maps included, and leaves its scene', () => {
    open();
    const compile = vi.fn();
    world.warmUp(compile);
    const materials = new Set(compile.mock.calls.map(([object]) => (object as Mesh).material));
    expect(materials.size).toBe(9);
    world.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
