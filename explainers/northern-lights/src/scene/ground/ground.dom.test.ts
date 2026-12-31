import { Mesh, ShaderMaterial } from 'three';
import type { Vector2 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { DESKTOP } from '@core/scene/stages.testkit';
import { createSceneTextures } from '@core/scene/textures';
import { WORLD_PARTS } from '../../ids';
import type { Inputs } from '../../ids';
import { OPENING, assemblyStateOf } from '../../model';
import { cameraFor } from '../framing.testkit';
import { loadStars } from '../worlds';
import type { GroundWorld, WorldResources } from '../worlds';
import type { GroundUniforms } from './lighting';
import { composeGround } from '.';

const TRIANGLES = 120_000;
const FRAME_S = 0.05;

const renderer = {
  render: vi.fn(),
  getRenderTarget: () => null,
  setRenderTarget: vi.fn(),
  getDrawingBufferSize: (into: Vector2) => into.set(960, 600),
};

const stateAt = (unit: number, change: Partial<Inputs> = {}, playing = false) =>
  assemblyStateOf({ ...OPENING, ...change }, unit, playing);

let world: GroundWorld;

function open(unit = 52, change: Partial<WorldResources> = {}): GroundWorld {
  const resources: WorldResources = {
    renderer,
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software: false,
    small: false,
    stillness: true,
    ...change,
  };
  world = runNow(composeGround(resources, stateAt(unit)));
  return world;
}

function meshOf(name: string): Mesh {
  const mesh = world.root.getObjectByName(name);
  if (!(mesh instanceof Mesh)) throw new Error(name);
  return mesh;
}

function uniformsOf(name = 'land'): GroundUniforms {
  const { material } = meshOf(name);
  if (!(material instanceof ShaderMaterial)) throw new Error(name);
  return material.uniforms as GroundUniforms;
}

afterEach(() => {
  world.dispose();
  vi.clearAllMocks();
});

describe('the ground world', () => {
  it('has an anchor for each of its parts', () => {
    open();
    expect([...world.labelAnchors().keys()].toSorted()).toEqual([...WORLD_PARTS.ground].toSorted());
  });

  it('keeps to its budget', () => {
    open();
    let triangles = 0;
    world.root.traverse((object) => {
      if (object instanceof Mesh) triangles += (object.geometry.getIndex()?.count ?? 3) / 3;
    });
    expect(triangles).toBeLessThan(TRIANGLES);
  });

  it('lights the snow green in the breakup and lets it fall dark before it', () => {
    open(10);
    const quiet = uniformsOf().uSky.value.y;
    world.setState(stateAt(52));
    const { x, y } = uniformsOf().uSky.value;
    expect(y).toBeGreaterThan(5 * quiet);
    expect(y).toBeGreaterThan(x);
  });

  it('shows the same light for the same moment', () => {
    open(52);
    const before = uniformsOf().uSky.value.toArray();
    world.setState(stateAt(90));
    world.setState(stateAt(52));
    expect(uniformsOf().uSky.value.toArray()).toEqual(before);
  });

  it('gives stars once it is dressed, and lines when they are wanted', async () => {
    open();
    expect(world.root.getObjectByName('stars')).toBeUndefined();
    runNow(world.dress(await loadStars()));
    expect(world.root.getObjectByName('stars')).toBeDefined();
    expect(world.root.getObjectByName('lines')?.visible).toBe(false);
    world.setState(stateAt(52, { view: { lines: true, labels: true } }));
    expect(world.root.getObjectByName('lines')?.visible).toBe(true);
  });

  it('draws again only while something moves', () => {
    open(52, { stillness: false });
    expect(world.update(FRAME_S, 1)).toBe(false);
    world.setState(stateAt(52, { standKm: 300 }));
    expect(world.update(FRAME_S, 1)).toBe(true);
    for (let frame = 0; frame < 60; frame += 1) world.update(FRAME_S, 1);
    expect(world.update(FRAME_S, 1)).toBe(false);
    world.setState(stateAt(52, { standKm: 300 }, true));
    expect(world.update(FRAME_S, 1)).toBe(true);
  });

  it('stands still when the reader wants stillness', () => {
    open(52);
    world.setState(stateAt(52, { standKm: 300 }, true));
    expect(world.update(FRAME_S, 1)).toBe(false);
  });

  it('draws the aurora before the first part that shows it', () => {
    open();
    const camera = cameraFor(stateAt(52), DESKTOP);
    const land = meshOf('land');
    land.onBeforeRender(
      ...([renderer, null, camera] as unknown as Parameters<Mesh['onBeforeRender']>),
    );
    expect(renderer.render).toHaveBeenCalled();
    expect(uniformsOf().uPictureSize.value.toArray()).toEqual([480, 300]);
  });
});
