import { afterEach, describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { createSceneTextures } from '@core/scene/textures';
import { AREA_SHAPE_IDS, PART_IDS, PRESET_IDS, REGION_IDS } from '../ids';
import type { TornadoInputs } from '../ids';
import { CYCLE, HOUSE_AT, OPENING, REST_UNITS, assemblyStateOf, markPlace } from '../model';
import { createAssembly, loadSurroundings } from './assembly';
import type { Assembly } from './assembly';

const FRAME = 0.05;
const DISTANCE = 1000;
const STEADY = { simplify: () => false, enrich: () => false } as const;

let assembly: Assembly;

function stateOf(change: Partial<TornadoInputs> = {}, unit?: number) {
  const inputs = { ...OPENING, ...change };
  return assemblyStateOf(inputs, unit ?? REST_UNITS[inputs.preset]);
}

async function build(change: Partial<TornadoInputs> = {}): Promise<void> {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software: false,
    small: false,
    stillness: false,
    film: STEADY,
  };
  assembly = runNow(createAssembly(resources, await loadSurroundings(), stateOf(change)));
}

afterEach(() => assembly.dispose());

describe('the assembly', () => {
  it('has an anchor for every part where the model puts it, and a region for every view', async () => {
    await build({ preset: 'funnel' });
    const anchors = assembly.labelAnchors();
    expect([...anchors.keys()].toSorted()).toEqual(PART_IDS.toSorted());
    PART_IDS.forEach((part) =>
      expect(anchors.get(part)?.position.toArray()).toEqual(
        [...markPlace(part, stateOf({ preset: 'funnel' }), assembly.landAt)].map((at) =>
          expect.closeTo(at, 6),
        ),
      ),
    );
    REGION_IDS.forEach((id) =>
      AREA_SHAPE_IDS.forEach((shape) => expect(assembly.region(id, shape).isEmpty()).toBe(false)),
    );
  });

  it('takes every chapter at every time', async () => {
    await build();
    PRESET_IDS.forEach((preset) => {
      for (let unit = 0; unit <= CYCLE; unit += 4) {
        assembly.setState(stateOf({ preset }, unit));
        assembly.setState(stateOf({ preset, held: false }, unit));
      }
      expect(() => assembly.update(FRAME, DISTANCE, true)).not.toThrow();
    });
  });

  it('moves while the page plays and rests while it is paused', async () => {
    await build();
    expect(assembly.update(FRAME, DISTANCE, true)).toBe(true);
    expect(assembly.update(FRAME, DISTANCE, false)).toBe(false);
  });

  it('keeps the labels off the tornado and the house, and nowhere else', async () => {
    await build({ preset: 'house' });
    const cover = assembly.cover();
    expect(cover?.min.y).toBeCloseTo(assembly.landAt(...HOUSE_AT), 6);
    assembly.setState(stateOf({ preset: 'radar' }));
    expect(assembly.cover()).toBeNull();
  });
});
