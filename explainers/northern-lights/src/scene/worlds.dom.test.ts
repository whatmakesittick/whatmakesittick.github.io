import { Scene, Vector2, Vector3 } from 'three';
import type { Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { DESKTOP, PHONE_PAGE } from '@core/scene/stages.testkit';
import { createSceneTextures } from '@core/scene/textures';
import { PART_IDS, SIGHT_IDS, WORLD_PARTS } from '../ids';
import type { AssemblyState, Inputs, SightId } from '../ids';
import { CYCLE, OPENING, assemblyStateOf } from '../model';
import { cameraFor, onStage } from './framing.testkit';
import { loadStars, openField, openGround, openOrbit } from './worlds';
import type { World, WorldResources } from './worlds';

const FRAME_S = 0.05;
const UNITS = [0, 10, 22, 24, 38, 47, 52, 66, 82, 100];

const resources: WorldResources = {
  renderer: {
    render: vi.fn(),
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
    getDrawingBufferSize: () => new Vector2(960, 600),
  },
  materials: new MaterialLibrary(),
  textures: createSceneTextures(),
  software: true,
  small: false,
  stillness: true,
};

const OPENERS: Readonly<Record<SightId, (first: AssemblyState) => Promise<World>>> = {
  async ground(first) {
    const world = runNow(await openGround(resources, first));
    runNow(world.dress(await loadStars()));
    return world;
  },
  orbit: async (first) => runNow(await openOrbit(resources, first)),
  field: async (first) => runNow(await openField(resources, first)),
};

const looks = (sight: SightId, ...changes: Partial<Inputs>[]): Inputs[] =>
  changes.map((change) => ({ ...OPENING, sight, ...change }));

const LINES = { lines: true, labels: true };

const LOOKS: Readonly<Record<SightId, readonly Inputs[]>> = {
  ground: looks(
    'ground',
    {},
    { standKm: 0 },
    { standKm: 800, view: LINES },
    { preset: 'watch', capture: 'eye' },
    { preset: 'watch', exposureStep: 6, filter: 'red' },
    { imf: 'north' },
  ),
  orbit: looks(
    'orbit',
    {},
    { preset: 'colours', energyStep: 0 },
    { preset: 'colours', energyStep: 19, filter: 'violet' },
    { preset: 'ring', kp: 9, city: 'tokyo', turned: true, view: LINES },
  ),
  field: looks(
    'field',
    { preset: 'wind', view: LINES },
    { preset: 'tail', view: LINES },
    { preset: 'wind', windKms: 900, imf: 'north', view: LINES },
  ),
};

const PLAIN_LOOKS: readonly Inputs[] = [
  LOOKS.ground[0],
  LOOKS.orbit[0],
  { ...LOOKS.orbit[0], preset: 'colours' },
  { ...LOOKS.orbit[0], preset: 'ring' },
  LOOKS.field[0],
  LOOKS.field[1],
];

let opened: World[] = [];

async function open(sight: SightId, inputs = LOOKS[sight][0]): Promise<World> {
  const world = await OPENERS[sight](assemblyStateOf(inputs, 52, false));
  new Scene().add(world.root);
  opened.push(world);
  return world;
}

function placesOf(world: World): Map<string, Vector3> {
  world.update(FRAME_S, 5);
  world.root.updateMatrixWorld(true);
  return new Map(
    [...world.labelAnchors()].map(([part, anchor]) => [
      part,
      anchor.getWorldPosition(new Vector3()),
    ]),
  );
}

beforeEach(() => {
  vi.stubGlobal('createImageBitmap', async () => ({ width: 4, height: 2, close: () => {} }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  opened.forEach((world) => world.dispose());
  opened = [];
});

describe('the three worlds', () => {
  it('share all parts, each with one anchor in one world', async () => {
    const worlds = await Promise.all(SIGHT_IDS.map((sight) => open(sight)));
    const parts = worlds.flatMap((world) => [...world.labelAnchors().keys()]);
    expect(parts.toSorted()).toEqual([...PART_IDS].toSorted());
    worlds.forEach((world, index) => {
      expect([...world.labelAnchors().keys()].toSorted()).toEqual(
        [...WORLD_PARTS[SIGHT_IDS[index]]].toSorted(),
      );
      world.labelAnchors().forEach((anchor, part) => {
        let top: Object3D = anchor;
        while (top.parent && top !== world.root) top = top.parent;
        expect(top, part).toBe(world.root);
      });
    });
  });

  it.each(SIGHT_IDS)('%s shows every state at every time', async (sight) => {
    const world = await open(sight);
    LOOKS[sight].forEach((inputs) =>
      UNITS.forEach((unit) => {
        world.setState(assemblyStateOf(inputs, unit, true));
        placesOf(world).forEach((place, part) =>
          expect(place.toArray().every(Number.isFinite), `${part} at ${unit}`).toBe(true),
        );
      }),
    );
  });

  it.each(SIGHT_IDS)('%s compiles its objects and leaves its scene', async (sight) => {
    const world = await open(sight);
    const compile = vi.fn();
    world.warmUp(compile);
    expect(compile).toHaveBeenCalled();
    world.dispose();
    expect(world.root.parent).toBeNull();
  });
});

const STEP = 0.25;
const FARTHEST_HOP_PERCENT = 3;

describe('the labels', () => {
  it.each(PLAIN_LOOKS.map((inputs) => [inputs.sight, inputs.preset, inputs] as const))(
    'never hop in %s of chapter %s',
    async (sight, _preset, inputs) => {
      const world = await open(sight, inputs);
      const sizes = [DESKTOP, PHONE_PAGE];
      const look = (unit: number) => {
        const state = assemblyStateOf(inputs, unit, true);
        world.setState(state);
        const places = placesOf(world);
        return sizes.map((size) => {
          const camera = cameraFor(state, size);
          return new Map([...places].map(([part, at]) => [part, onStage(at, camera, size)]));
        });
      };
      let before = look(0);
      for (let step = 1; step <= CYCLE / STEP; step += 1) {
        const now = look(step * STEP);
        now.forEach((parts, index) =>
          parts.forEach(([across, down], part) => {
            const [wasAcross, wasDown] = before[index].get(part) ?? [across, down];
            const onIt = [across, down, wasAcross, wasDown].every((at) => at > 0 && at < 100);
            const hop = onIt ? Math.hypot(across - wasAcross, down - wasDown) : 0;
            expect(hop, `${part} at ${(step * STEP).toFixed(2)}`).toBeLessThan(
              FARTHEST_HOP_PERCENT,
            );
          }),
        );
        before = now;
      }
    },
    60_000,
  );
});
