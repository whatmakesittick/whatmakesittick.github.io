import type { Object3D } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import { AREA_SHAPE_IDS, PART_IDS, PRESET_IDS, REGION_IDS } from '../ids';
import type { PartId, VolcanoInputs } from '../ids';
import { CYCLE, OPENING, assemblyStateOf, pipePoint } from '../model';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import type { SummitGround } from './geometry/summitGround';
import { STEADY } from './stages.testkit';

const FRAME = 0.05;
const DISTANCE = 100;

let assembly: Assembly;

function build(change: Partial<VolcanoInputs> = {}, unit = 72, stillness = false): void {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software: false,
    small: false,
    stillness,
    film: STEADY,
  };
  assembly = runNow(createAssembly(resources, assemblyStateOf({ ...OPENING, ...change }, unit)));
}

function show(change: Partial<VolcanoInputs>, unit: number): void {
  assembly.setState(assemblyStateOf({ ...OPENING, ...change }, unit));
}

function anchorOf(part: PartId): Object3D {
  const anchor = assembly.labelAnchors().get(part);
  if (!anchor) throw new Error(`No anchor for ${part}`);
  return anchor;
}

afterEach(() => assembly.dispose());

describe('assembly', () => {
  it('has an anchor for every part and a region for every view', () => {
    build();
    expect([...assembly.labelAnchors().keys()].toSorted()).toEqual(PART_IDS.toSorted());
    REGION_IDS.forEach((id) =>
      AREA_SHAPE_IDS.forEach((shape) => expect(assembly.region(id, shape).isEmpty()).toBe(false)),
    );
  });

  it('puts the inside of the pipe before the camera only on the ride', () => {
    build();
    const rush = assembly.root.getObjectByName('rush');
    expect(rush?.visible).toBe(false);
    assembly.rush({ travel: 4, ahead: 90, share: 0, torn: 0 });
    expect(rush?.visible).toBe(true);
    assembly.rush(null);
    expect(rush?.visible).toBe(false);
  });

  it('takes every chapter at every time', () => {
    build();
    PRESET_IDS.forEach((preset) => {
      for (let unit = 0; unit <= CYCLE; unit += 4) show({ preset }, unit);
      expect(() => assembly.update(FRAME, DISTANCE)).not.toThrow();
    });
  });

  it('hides a label with the thing it names', () => {
    build();
    expect(isShown(anchorOf('southFountain'))).toBe(true);
    show({ view: { ...OPENING.view, ground: false } }, 20);
    expect(isShown(anchorOf('southFountain'))).toBe(false);
    expect(isShown(anchorOf('plume'))).toBe(false);
    expect(isShown(anchorOf('groundLift'))).toBe(false);
    show({ preset: 'fallout', piece: 30 }, 55);
    expect(isShown(anchorOf('landing'))).toBe(true);
    expect(isShown(anchorOf('pahala'))).toBe(false);
    show({ preset: 'fallout', piece: 90 }, 55);
    expect(isShown(anchorOf('landing'))).toBe(false);
    expect(isShown(anchorOf('pahala'))).toBe(true);
  });

  it('takes the chase target up the pipe', () => {
    build({ preset: 'gas', depthM: 1500 }, 55, true);
    show({ preset: 'gas', depthM: 300 }, 55);
    assembly.update(FRAME, DISTANCE);
    const [x, y, z] = pipePoint(300);
    const { position } = assembly.chaseTarget();
    expect(position.x).toBeCloseTo(x, 6);
    expect(position.y).toBeCloseTo(y, 6);
    expect(position.z).toBeCloseTo(z, 6);
    expect(assembly.region('pipe', 'wide').containsPoint(position)).toBe(true);
  });

  it('stands on the coarse ground until the fine one is laid', () => {
    build();
    expect(assembly.groundAt(0, 0)).toBe(0);
    expect(assembly.groundAt(12, -5)).toBeLessThan(-0.6);
    const close = vi.fn();
    const fine: SummitGround = {
      box: { westM: 100, eastM: 100, northM: 100, southM: 100 },
      columns: 2,
      rows: 2,
      heights: new Float32Array(4).fill(0.7),
      colours: { width: 1, height: 1, close },
      groundAt: () => 0.7,
    };
    assembly.layGround(fine);
    expect(assembly.groundAt(12, -5)).toBe(0.7);
    assembly.dispose();
    expect(close).toHaveBeenCalledOnce();
  });

  it('compiles something hidden before it is needed', () => {
    build();
    const compile = vi.fn();
    assembly.warmUp(compile);
    expect(compile).toHaveBeenCalled();
  });
});
