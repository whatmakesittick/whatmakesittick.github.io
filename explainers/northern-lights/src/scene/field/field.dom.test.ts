import { PerspectiveCamera, Scene } from 'three';
import type { Mesh, Vector2, Vector4 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { DESKTOP, PHONE_PAGE } from '@core/scene/stages.testkit';
import { createSceneTextures } from '@core/scene/textures';
import { WORLD_PARTS } from '../../ids';
import type { Inputs } from '../../ids';
import { CYCLE, OPENING, assemblyStateOf } from '../../model';
import { cameraFor, onStage } from '../framing.testkit';
import type { World, WorldResources } from '../worlds';
import { EASE_S } from './constants';
import { composeField } from '.';

const WIND: Inputs = {
  ...OPENING,
  sight: 'field',
  preset: 'wind',
  view: { lines: true, labels: true },
};
const TAIL: Inputs = { ...WIND, preset: 'tail' };
const NORTH: Inputs = { ...WIND, imf: 'north' };
const FRAME_S = 0.05;
const MOST_TRIANGLES = 80_000;
const MOST_DRAWS = 35;
const HOP_PERCENT = 3;

let worlds: World[] = [];

function open(own: Partial<WorldResources> = {}, inputs = WIND, unit = 4) {
  const scenes: Scene[] = [];
  const renderer = {
    render: vi.fn((scene: Scene) => {
      if (!scenes.includes(scene)) scenes.push(scene);
    }),
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
    getDrawingBufferSize: (size: Vector2) => size.set(960, 600),
  };
  const world = runNow(
    composeField(
      {
        renderer: renderer as unknown as WorldResources['renderer'],
        materials: new MaterialLibrary(),
        textures: createSceneTextures(),
        software: false,
        small: false,
        stillness: true,
        ...own,
      },
      assemblyStateOf(inputs, unit, true),
    ),
  );
  new Scene().add(world.root);
  worlds.push(world);
  const picture = world.root.getObjectByName('picture') as Mesh;
  const look = () => {
    const camera = new PerspectiveCamera();
    camera.position.set(0, 10, 50);
    camera.updateMatrixWorld(true);
    picture.onBeforeRender(
      ...([null, null, camera] as unknown as Parameters<typeof picture.onBeforeRender>),
    );
  };
  return { world, renderer, scenes, look };
}

function readingOf<Value>(scenes: readonly Scene[], name: string, uniform: string): Value {
  const { material } = scenes[0].getObjectByName(name) as Mesh;
  const { uniforms } = material as unknown as { uniforms: Record<string, { value: Value }> };
  return uniforms[uniform].value;
}

function sheetOf(scenes: readonly Scene[]): number[] {
  return [...readingOf<{ image: { data: Float32Array } }>(scenes, 'lines', 'uSheet').image.data];
}

afterEach(() => {
  worlds.forEach((world) => world.dispose());
  worlds = [];
});

describe('the field world', () => {
  it('anchors each of its parts', () => {
    const { world } = open();
    expect([...world.labelAnchors().keys()].toSorted()).toEqual([...WORLD_PARTS.field].toSorted());
  });

  it('draws its own picture within the budget', () => {
    const { scenes, look, renderer } = open();
    look();
    let [draws, triangles] = [renderer.render.mock.calls.length - 1, 0];
    scenes[0].traverse((object) => {
      const { geometry } = object as Mesh & { geometry?: { instanceCount?: number } };
      if (!geometry) return;
      draws += 1;
      const corners = geometry.index?.count ?? 0;
      triangles += (corners / 3) * ((geometry as { instanceCount?: number }).instanceCount ?? 1);
    });
    expect(draws).toBeLessThanOrEqual(MOST_DRAWS);
    expect(triangles).toBeLessThanOrEqual(MOST_TRIANGLES);
  });

  it('is a function of the moment, forwards and backwards', () => {
    const { world, scenes, look } = open();
    look();
    world.setState(assemblyStateOf(WIND, 30, true));
    const there = sheetOf(scenes);
    world.setState(assemblyStateOf(WIND, 60, true));
    world.setState(assemblyStateOf(NORTH, 12, true));
    world.setState(assemblyStateOf(WIND, 30, true));
    expect(sheetOf(scenes)).toEqual(there);
  });

  it('holds only finite places at every moment', () => {
    const { world, scenes, look } = open();
    look();
    [WIND, TAIL, NORTH, { ...WIND, windKms: 300 }, { ...WIND, windKms: 900 }].forEach((inputs) =>
      [0, 10, 22, 22.5, 24, 38, 50, 66, 82, 100].forEach((unit) => {
        world.setState(assemblyStateOf(inputs, unit, true));
        expect(sheetOf(scenes).every(Number.isFinite), `${inputs.imf} ${unit}`).toBe(true);
      }),
    );
  });

  it('flashes at the snap, when the clock of the snap starts, and not before', () => {
    const { world, scenes, look } = open({}, TAIL, 20);
    look();
    const flash = () => readingOf<Vector4>(scenes, 'spark', 'uKnot').z;
    expect(flash()).toBe(0);
    world.setState(assemblyStateOf(TAIL, 22, true));
    expect(flash()).toBeGreaterThan(1);
    world.setState(assemblyStateOf({ ...TAIL, imf: 'north' }, 22, true));
    expect(flash()).toBe(0);
  });

  it('shows the spacecraft in the tail only, and lets them come and go softly', () => {
    const { world, scenes, look } = open({ stillness: false });
    look();
    const shown = () =>
      ['marks', 'booms', 'craft'].map((name) => {
        expect(scenes[0].getObjectByName(name)?.visible).toBe(
          readingOf<number>(scenes, name, 'uShown') > 0,
        );
        return readingOf<number>(scenes, name, 'uShown');
      });
    expect(shown()).toEqual([0, 0, 0]);
    world.setState(assemblyStateOf(TAIL, 4, true));
    expect(shown()).toEqual([0, 0, 0]);
    world.update(EASE_S.craft / 2, 5);
    shown().forEach((share) => expect(share).toBeCloseTo(0.5));
    world.update(EASE_S.craft, 5);
    expect(shown()).toEqual([1, 1, 1]);
    world.setState(assemblyStateOf(WIND, 4, true));
    world.update(EASE_S.craft, 5);
    expect(shown()).toEqual([0, 0, 0]);
  });

  it('eases a new wind and rests afterwards', () => {
    const { world } = open({ stillness: false });
    expect(world.update(FRAME_S, 5)).toBe(false);
    world.setState(assemblyStateOf({ ...WIND, windKms: 700 }, 4, true));
    expect(world.update(FRAME_S, 5)).toBe(true);
    for (let step = 0; step < 20; step += 1) world.update(FRAME_S, 5);
    expect(world.update(FRAME_S, 5)).toBe(false);
  });

  it('jumps when the reader asked for stillness', () => {
    const { world } = open();
    world.setState(assemblyStateOf({ ...NORTH, windKms: 700 }, 4, true));
    expect(world.update(FRAME_S, 5)).toBe(false);
  });

  it.each([WIND, TAIL])('never lets a label hop', (inputs) => {
    const { world } = open({}, inputs);
    const look = (unit: number) => {
      const state = assemblyStateOf(inputs, unit, true);
      world.setState(state);
      return [DESKTOP, PHONE_PAGE].flatMap((size) => {
        const camera = cameraFor(state, size);
        return [...world.labelAnchors().values()].map(({ position }) =>
          onStage(position.clone(), camera, size),
        );
      });
    };
    let before = look(0);
    for (let unit = 0.5; unit <= CYCLE; unit += 0.5) {
      const now = look(unit);
      now.forEach(([across, down], at) => {
        const [wasAcross, wasDown] = before[at];
        const seen = [across, down, wasAcross, wasDown].every((value) => value > 0 && value < 100);
        const hop = seen ? Math.hypot(across - wasAcross, down - wasDown) : 0;
        expect(hop).toBeLessThan(HOP_PERCENT * 2);
      });
      before = now;
    }
  });

  it('compiles everything and leaves its scene', () => {
    const { world } = open();
    const compile = vi.fn();
    world.warmUp(compile);
    expect(compile.mock.calls.length).toBeGreaterThan(2);
    world.dispose();
    expect(world.root.parent).toBeNull();
  });
});
