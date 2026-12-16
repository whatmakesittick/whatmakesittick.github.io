import { Vector3 } from 'three';
import type { Object3D } from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { createSceneTextures } from '@core/scene/textures';
import { BOOSTER_PART_IDS, PART_IDS, SHIP_PART_IDS } from '../ids';
import type { AssemblyState, PartId } from '../ids';
import { runAt } from '../model/run';
import { createStarshipCatchAssembly } from './starshipCatchAssembly';

const HANG_PHASE = 62;
const SHIP_HANG_PHASE = 105;
const FALL_PHASE = 5;
const REST_PHASE = 108.5;
const SETTLED_SECONDS = 1;

function stateAt(phase: number, playing = false): AssemblyState {
  return {
    phase,
    playing,
    run: runAt(phase),
    view: { forces: true, path: true, arms: false, labels: true },
  };
}

function shownInWorld(object: Object3D): boolean {
  let node: Object3D | null = object;
  while (node) {
    if (!node.visible) return false;
    node = node.parent;
  }
  return true;
}

describe('starship catch assembly', () => {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    camera: new Vector3(200, 80, 200),
  };
  const assembly = runNow(createStarshipCatchAssembly(resources, stateAt(HANG_PHASE)));

  afterAll(() => assembly.dispose());

  it('anchors every part within its bounds', () => {
    PART_IDS.forEach((id) => expect(assembly.labelAnchors().has(id)).toBe(true));
    expect(assembly.bounds.isEmpty()).toBe(false);
  });

  it('hides the labels of the vehicle that is not flying', () => {
    assembly.setState(stateAt(SHIP_HANG_PHASE));
    assembly.root.updateMatrixWorld(true);
    const anchors = assembly.labelAnchors();
    const parted = (ids: readonly PartId[]) => ids.map((id) => anchors.get(id) as Object3D);
    parted(BOOSTER_PART_IDS)
      .filter((anchor) => anchor !== assembly.root)
      .forEach((anchor) => expect(shownInWorld(anchor)).toBe(false));
    parted(SHIP_PART_IDS)
      .filter((anchor) => anchor !== assembly.root)
      .forEach((anchor) => expect(shownInWorld(anchor)).toBe(true));
  });

  it('rests once a hanging vehicle is paused', () => {
    assembly.setState(stateAt(REST_PHASE));
    assembly.update(SETTLED_SECONDS);
    expect(assembly.update(SETTLED_SECONDS)).toBe(false);
  });

  it('scrubs back to the fall without errors', () => {
    expect(() => assembly.setState(stateAt(FALL_PHASE))).not.toThrow();
  });
});
