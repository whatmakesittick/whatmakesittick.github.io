import { Scene } from 'three';
import type { Mesh, Vector2 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { DESKTOP, PHONE_PAGE } from '@core/scene/stages.testkit';
import { createSceneTextures } from '@core/scene/textures';
import { CITY_IDS, CITY_PINS, WORLD_PARTS } from '../../ids';
import type { Inputs, PartId } from '../../ids';
import { CYCLE, KP_RANGE, OPENING, assemblyStateOf } from '../../model';
import { cameraFor, onStage } from '../framing.testkit';
import type { NightEarthImages } from '../geometry/nightEarthData';
import type { World, WorldResources } from '../worlds';
import { composeOrbit } from '.';

const BAY: Inputs = { ...OPENING, sight: 'orbit', view: { lines: false, labels: true } };
const RING: Inputs = { ...BAY, preset: 'ring', kp: 5 };
const CURTAIN: Inputs = { ...BAY, preset: 'colours' };
const FRAME_S = 0.05;
const MOST_TRIANGLES = 60_000;
const MOST_DRAWS = 25;
const HOP_PERCENT = 3;
const ROOM_PERCENT = 15;

const image = (width: number, height: number) => ({ width, height }) as ImageBitmap;
const IMAGES: NightEarthImages = {
  land: image(2048, 1024),
  lights: image(3072, 1536),
  nearLights: image(2400, 1097),
  nearBox: [-130, 36, -60, 68],
};

let worlds: World[] = [];

function open(inputs = BAY, own: Partial<WorldResources> = {}, unit = 52) {
  const drawn: Scene[] = [];
  const renderer = {
    render: vi.fn((scene: Scene) => {
      drawn.push(scene);
    }),
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
    getDrawingBufferSize: (size: Vector2) => size.set(960, 600),
  };
  const world = runNow(
    composeOrbit(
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
      IMAGES,
    ),
  );
  new Scene().add(world.root);
  worlds.push(world);
  const part = (name: string) => world.root.getObjectByName(name) as Mesh;
  const look = () => {
    drawn.length = 0;
    const globe = part('globe');
    const camera = cameraFor(assemblyStateOf(inputs, unit, true), DESKTOP);
    globe.onBeforeRender(
      ...([null, null, camera] as unknown as Parameters<typeof globe.onBeforeRender>),
    );
    return drawn;
  };
  const level = (name: string, uniform: string): unknown =>
    (part(name).material as unknown as { uniforms: Record<string, { value: unknown }> }).uniforms[
      uniform
    ].value;
  return { world, part, look, level };
}

function trianglesOf(root: { traverse: Scene['traverse'] }): [draws: number, triangles: number] {
  let [draws, triangles] = [0, 0];
  root.traverse((object) => {
    const { geometry } = object as Mesh;
    if (!geometry) return;
    draws += 1;
    const copies = (geometry as { instanceCount?: number }).instanceCount ?? 1;
    triangles += ((geometry.index?.count ?? 0) / 3) * copies;
  });
  return [draws, triangles];
}

afterEach(() => {
  worlds.forEach((world) => world.dispose());
  worlds = [];
});

describe('the orbit world', () => {
  it('anchors each of its parts', () => {
    const { world } = open();
    expect([...world.labelAnchors().keys()].toSorted()).toEqual([...WORLD_PARTS.orbit].toSorted());
  });

  it('draws within the budget', () => {
    [BAY, RING, CURTAIN].forEach((inputs) => {
      const { world, look } = open({ ...inputs, view: { lines: true, labels: true } });
      const counted = [world.root, ...look()].map(trianglesOf);
      const [draws, triangles] = [0, 1].map((at) =>
        counted.reduce((sum, each) => sum + each[at], 0),
      );
      expect(draws).toBeLessThanOrEqual(MOST_DRAWS);
      expect(triangles).toBeLessThanOrEqual(MOST_TRIANGLES);
    });
  });

  it('shows the scale only beside the curtain and the pins everywhere else', () => {
    const { world, part } = open();
    [
      [BAY, false],
      [RING, false],
      [CURTAIN, true],
    ].forEach(([inputs, isCurtain]) => {
      world.setState(assemblyStateOf(inputs as Inputs, 52, true));
      expect(part('heights').visible).toBe(isCurtain);
      expect(part('pins').visible).toBe(!isCurtain);
    });
  });

  it('turns the night to the city that was asked for', () => {
    const { world, level } = open(RING);
    const before = String(Object.values(level('globe', 'uSun') as object));
    world.setState(assemblyStateOf({ ...RING, city: 'tokyo', turned: true }, 52, true));
    expect(String(Object.values(level('globe', 'uSun') as object))).not.toBe(before);
  });

  it('eases to a new ring and then rests', () => {
    const { world, level } = open(BAY, { stillness: false });
    const still = (inputs: Inputs) => assemblyStateOf(inputs, 52, false);
    world.setState(still(BAY));
    world.update(5, 1);
    world.setState(still({ ...RING, kp: 9 }));
    let least = 1;
    let frames = 0;
    while (world.update(FRAME_S, 1) && frames < 100) {
      least = Math.min(least, level('globe', 'uShown') as number);
      frames += 1;
    }
    expect(frames).toBeGreaterThan(5);
    expect(frames).toBeLessThan(30);
    expect(least).toBeLessThan(0.3);
    expect(level('globe', 'uShown')).toBe(1);
  });

  it('splits green and red strictly only for a set energy', () => {
    const { world, level } = open(CURTAIN);
    expect(level('globe', 'uPure')).toBe(0);
    world.setState(assemblyStateOf({ ...CURTAIN, energyStep: 0 }, 52, false));
    expect(level('globe', 'uPure')).toBe(1);
  });

  it('brings a filter and an energy while the clock is paused, and then rests', () => {
    const { world } = open(CURTAIN, { stillness: false });
    const framesUntilRest = (inputs: Inputs) => {
      world.setState(assemblyStateOf(inputs, 47, false));
      let frames = 0;
      while (world.update(FRAME_S, 1) && frames < 100) frames += 1;
      return frames;
    };
    framesUntilRest(CURTAIN);
    [
      { ...CURTAIN, filter: 'red' as const },
      { ...CURTAIN, energyStep: 0 },
    ].forEach((inputs) => {
      const frames = framesUntilRest(inputs);
      expect(frames).toBeGreaterThan(5);
      expect(frames).toBeLessThan(60);
    });
  });

  it('hands the eye of the camera to the shaders', () => {
    const { look, level } = open();
    look();
    const { x, y, z } = level('stars', 'uEye') as Record<'x' | 'y' | 'z', number>;
    expect(Math.hypot(x, y, z)).toBeGreaterThan(1);
  });

  it('jumps when the reader asked for stillness', () => {
    const { world } = open();
    world.setState(assemblyStateOf({ ...RING, kp: 9 }, 52, false));
    expect(world.update(FRAME_S, 1)).toBe(false);
  });

  it.each([BAY, CURTAIN])('keeps the names calm', (inputs) => {
    const { world } = open(inputs);
    const look = (unit: number) => {
      const state = assemblyStateOf(inputs, unit, true);
      world.setState(state);
      return [DESKTOP, PHONE_PAGE].flatMap((size) => {
        const camera = cameraFor(state, size);
        return [...world.labelAnchors().values()].map(({ position }) =>
          onStage(position, camera, size),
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

  it('keeps the name of the ring away from the named pin', () => {
    const { world } = open(RING);
    CITY_IDS.forEach((city) =>
      [false, true].forEach((turned) => {
        for (let kp = KP_RANGE.min; kp <= KP_RANGE.max; kp += 1) {
          const state = assemblyStateOf({ ...RING, city, turned, kp }, 52, true);
          world.setState(state);
          const camera = cameraFor(state, PHONE_PAGE);
          const spot = (part: PartId) => {
            const anchor = world.labelAnchors().get(part);
            if (!anchor) throw new Error(part);
            return onStage(anchor.position, camera, PHONE_PAGE);
          };
          const [oval, pin] = [spot('oval'), spot(CITY_PINS[city])];
          expect(Math.hypot(oval[0] - pin[0], oval[1] - pin[1])).toBeGreaterThan(ROOM_PERCENT);
        }
      }),
    );
  });
});
