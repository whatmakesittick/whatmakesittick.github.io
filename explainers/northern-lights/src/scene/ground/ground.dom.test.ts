import { Mesh, ShaderMaterial, Vector3 } from 'three';
import type { Vector2 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { DESKTOP, PHONE_PAGE } from '@core/scene/stages.testkit';
import { createSceneTextures } from '@core/scene/textures';
import { WORLD_PARTS } from '../../ids';
import type { Inputs } from '../../ids';
import { OPENING, assemblyStateOf } from '../../model';
import { cameraFor, onStage } from '../framing.testkit';
import { loadStars } from '../worlds';
import type { GroundWorld, WorldResources } from '../worlds';
import type { GroundUniforms } from './lighting';
import { composeGround } from '.';

const TRIANGLES = 120_000;
const FRAME_S = 0.05;
const STILL_PERCENT = 1;
const MOST_FRAMES = 100;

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

function lookAt(unit: number, standKm = 82): void {
  const camera = cameraFor(stateAt(unit, { standKm }), DESKTOP);
  meshOf('land').onBeforeRender(
    ...([renderer, null, camera] as unknown as Parameters<Mesh['onBeforeRender']>),
  );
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

  it('changes to the eye while the clock is paused, and then rests', () => {
    open(52, { stillness: false });
    const camera = uniformsOf().uSky.value.toArray();
    world.setState(stateAt(52, { capture: 'eye' }));
    let frames = 0;
    while (world.update(FRAME_S, 1) && frames < MOST_FRAMES) frames += 1;
    expect(frames).toBeGreaterThan(5);
    expect(frames).toBeLessThan(MOST_FRAMES);
    expect(uniformsOf().uSky.value.toArray()).not.toEqual(camera);
  });

  it('stands still when the reader wants stillness', () => {
    open(52);
    world.setState(stateAt(52, { standKm: 300 }, true));
    expect(world.update(FRAME_S, 1)).toBe(false);
  });

  it('keeps the labels of the curtain in the picture on both devices', () => {
    open();
    [20, 47, 50, 50.5, 51, 52, 58, 66, 80, 90, 100].forEach((unit) => {
      const state = stateAt(unit);
      world.setState(state);
      world.root.updateMatrixWorld(true);
      [DESKTOP, PHONE_PAGE].forEach((size) => {
        const camera = cameraFor(state, size);
        (['arc', 'rays', 'fieldLine', 'patch'] as const).forEach((part) => {
          const at = world.labelAnchors().get(part)?.getWorldPosition(new Vector3());
          const [across, down] = onStage(at ?? new Vector3(), camera, size);
          [across, down].forEach((place) => {
            expect(place, `${part} at ${unit}`).toBeGreaterThan(5);
            expect(place, `${part} at ${unit}`).toBeLessThan(95);
          });
        });
      });
    });
  });

  it('holds the labels of the breakup in one place while the clock runs', () => {
    open();
    const placesAt = (unit: number) => {
      const state = stateAt(unit);
      world.setState(state);
      world.root.updateMatrixWorld(true);
      const camera = cameraFor(state, PHONE_PAGE);
      return (['rays', 'fieldLine', 'patch'] as const).map((part) => {
        const at = world.labelAnchors().get(part)?.getWorldPosition(new Vector3());
        return onStage(at ?? new Vector3(), camera, PHONE_PAGE);
      });
    };
    const first = placesAt(50);
    [51, 52, 54, 58, 66, 74, 82, 90, 100].forEach((unit) =>
      placesAt(unit).forEach(([across, down], part) => {
        const [wasAcross, wasDown] = first[part];
        expect(Math.hypot(across - wasAcross, down - wasDown)).toBeLessThan(STILL_PERCENT);
      }),
    );
  });

  it('draws the aurora and its mirror before the first part that shows them', () => {
    open();
    lookAt(52);
    expect(renderer.render).toHaveBeenCalled();
    expect(uniformsOf().uPictureSize.value.toArray()).toEqual([480, 300]);
    expect(uniformsOf().uMirror.value).not.toBeNull();
  });

  it('keeps its things upright at the horizon and lets them lean on the way up', () => {
    open();
    lookAt(52, 82);
    expect(uniformsOf().uShift.value).toBeGreaterThan(0.8);
    lookAt(52, 0);
    expect(uniformsOf().uShift.value).toBe(0);
  });
});
