import { Scene } from 'three';
import type { Object3D } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { createSceneTextures } from '@core/scene/textures';
import { PART_IDS } from '../ids';
import type { Inputs, PartId } from '../ids';
import { OPENING, assemblyStateOf } from '../model';
import { loadRim, openGround, openSpace, openSun } from './worlds';
import type { WorldResources } from './worlds';

const FRAME_S = 0.05;
const UNITS = [0, 5, 26, 37, 41, 50, 59.5, 75, 95, 100];

const resources: WorldResources = {
  renderer: { render: vi.fn(), getRenderTarget: () => null, setRenderTarget: vi.fn() },
  materials: new MaterialLibrary(),
  textures: createSceneTextures(),
  software: true,
  small: false,
  stillness: true,
};

interface OpenWorld {
  readonly root: Object3D;
  show(inputs: Inputs, unit: number): void;
  update(deltaSeconds: number, cameraDistance: number): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  warmUp(compile: (object: Object3D) => void): void;
  dispose(): void;
}

const GROUND: Inputs = { ...OPENING, sight: 'ground', preset: 'ground' };
const SUN: Inputs = { ...OPENING, sight: 'sun', preset: 'corona' };

function missing(): never {
  throw new Error('this world has no reading for the state');
}

const OPENERS = {
  async space(): Promise<OpenWorld> {
    const read = (inputs: Inputs, unit: number) => {
      const { space, view } = assemblyStateOf(inputs, unit);
      return [space ?? missing(), view as Parameters<typeof openSpace>[2]] as const;
    };
    const world = runNow(await openSpace(resources, ...read(OPENING, 26)));
    return { ...world, show: (inputs, unit) => world.setState(...read(inputs, unit)) };
  },
  async ground(): Promise<OpenWorld> {
    const read = (inputs: Inputs, unit: number) => {
      const { ground, view } = assemblyStateOf(inputs, unit);
      return [ground ?? missing(), view as Parameters<typeof openGround>[2]] as const;
    };
    const world = runNow(await openGround(resources, ...read(GROUND, 26)));
    return { ...world, show: (inputs, unit) => world.setState(...read(inputs, unit)) };
  },
  async sun(): Promise<OpenWorld> {
    const read = (inputs: Inputs, unit: number) => {
      const { sun, view } = assemblyStateOf(inputs, unit);
      return [sun ?? missing(), view as Parameters<typeof openSun>[2]] as const;
    };
    const world = runNow(await openSun(resources, ...read(SUN, 26), loadRim()));
    return { ...world, show: (inputs, unit) => world.setState(...read(inputs, unit)) };
  },
};

const GLASSES = { ...OPENING.view, glasses: true };

const LOOKS: Readonly<Record<keyof typeof OPENERS, readonly Inputs[]>> = {
  space: [
    OPENING,
    { ...OPENING, distance: 'true' },
    { ...OPENING, preset: 'months', event: 'oct29' },
    { ...OPENING, preset: 'track', event: 'last' },
    { ...OPENING, event: 'feb6' },
    { ...OPENING, probeKm: 3400 },
    { ...OPENING, pinned: true, place: 'berlin' },
  ],
  ground: [GROUND, { ...GROUND, gaze: 'floor' }, { ...GROUND, view: GLASSES }],
  sun: [
    SUN,
    { ...SUN, preset: 'discs', place: 'luxor', moonKm: 403_000 },
    { ...SUN, event: 'feb6', place: 'atlantic' },
    { ...SUN, event: 'last', place: 'kyiv' },
    { ...SUN, exposure: 0, view: GLASSES },
  ],
};

const SIGHTS = Object.keys(OPENERS) as (keyof typeof OPENERS)[];
let opened: OpenWorld[] = [];

async function open(sight: keyof typeof OPENERS): Promise<OpenWorld> {
  const world = await OPENERS[sight]();
  new Scene().add(world.root);
  opened.push(world);
  return world;
}

afterEach(() => {
  opened.forEach((world) => world.dispose());
  opened = [];
});

describe('the three worlds', () => {
  it('share all parts, each with one anchor in one world', async () => {
    const worlds = await Promise.all(SIGHTS.map(open));
    const parts = worlds.flatMap((world) => [...world.labelAnchors().keys()]);
    expect(parts.toSorted()).toEqual([...PART_IDS].toSorted());
    worlds.forEach(({ root, labelAnchors }) =>
      labelAnchors().forEach((anchor, part) => {
        let top = anchor;
        while (top.parent && top !== root) top = top.parent;
        expect(top, part).toBe(root);
      }),
    );
  });

  it.each(SIGHTS)('%s shows every state at every time', async (sight) => {
    const world = await open(sight);
    LOOKS[sight].forEach((inputs) =>
      UNITS.forEach((unit) => {
        world.show(inputs, unit);
        world.update(FRAME_S, 5);
        world.root.updateMatrixWorld(true);
        world.labelAnchors().forEach((anchor, part) => {
          const finite = anchor.matrixWorld.elements.every(Number.isFinite);
          expect(finite, `${part} at ${unit}`).toBe(true);
        });
      }),
    );
  });

  it.each(SIGHTS)('%s compiles its objects and leaves its scene', async (sight) => {
    const world = await open(sight);
    const compile = vi.fn();
    world.warmUp(compile);
    expect(compile).toHaveBeenCalled();
    world.dispose();
    expect(world.root.parent).toBeNull();
  });
});
