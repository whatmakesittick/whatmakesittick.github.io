import { Vector3 } from 'three';
import type { DirectionalLight, Object3D, PointLight } from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { createSceneTextures } from '@core/scene/textures';
import { ANCHOR_IDS, CUT_IDS, PART_IDS } from '../ids';
import type { AssemblyState, CutId } from '../ids';
import { WORKING_SHARE } from '../model/constants';
import { FACE_CHECK_SPOT } from '../model/layout';
import { runAt } from '../model/run';
import { createTunnelBoringMachineAssembly } from './tunnelBoringMachineAssembly';

const PHASES = [0, 61, 106, 131, 146, 170];
const OPENING_PHASE = 10;
const FACE_CHECK_PHASE = 106;
const SHAFT_PHASE = 146;
const SETTLE_SECONDS = 1;
const SETTLE_STEPS = 4;
const CAMERA_DISTANCE = 40;
const LAMP_REACH_M = 2;

function stateAt(phase: number, cut: CutId = 'section', playing = false): AssemblyState {
  return {
    phase,
    playing,
    run: runAt(phase, 'sand', WORKING_SHARE),
    view: { ground: true, flow: true, forces: true, labels: true },
    cut,
    soil: 'sand',
  };
}

function inside(root: Object3D, object: Object3D): boolean {
  let node: Object3D | null = object;
  while (node) {
    if (node === root) return true;
    node = node.parent;
  }
  return false;
}

describe('tunnel boring machine assembly', () => {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    camera: new Vector3(30, 15, 35),
  };
  const assembly = runNow(createTunnelBoringMachineAssembly(resources, stateAt(OPENING_PHASE)));
  const named = <T extends Object3D>(name: string) => assembly.root.getObjectByName(name) as T;

  afterAll(() => assembly.dispose());

  it('anchors every part and every camera anchor inside the root', () => {
    const anchors = assembly.labelAnchors();
    PART_IDS.forEach((id) => expect(inside(assembly.root, anchors.get(id) as Object3D)).toBe(true));
    ANCHOR_IDS.forEach((id) => expect(inside(assembly.root, assembly.anchor(id))).toBe(true));
    expect(assembly.bounds.isEmpty()).toBe(false);
  });

  it('takes every phase and every cut without errors', () => {
    PHASES.forEach((phase) =>
      CUT_IDS.forEach((cut) => expect(() => assembly.setState(stateAt(phase, cut))).not.toThrow()),
    );
  });

  it('rests once paused', () => {
    assembly.setState(stateAt(SHAFT_PHASE, 'none'));
    for (let step = 0; step < SETTLE_STEPS; step += 1) {
      assembly.update(SETTLE_SECONDS, CAMERA_DISTANCE);
    }
    expect(assembly.update(SETTLE_SECONDS, CAMERA_DISTANCE)).toBe(false);
  });

  it('brings daylight into the shaft and the lamp to the face check', () => {
    assembly.setState(stateAt(OPENING_PHASE));
    expect(named<DirectionalLight>('daylight').intensity).toBe(0);
    assembly.setState(stateAt(FACE_CHECK_PHASE));
    const lamp = named<PointLight>('shieldLamp').position;
    expect(lamp.distanceTo(new Vector3(...FACE_CHECK_SPOT.position))).toBeLessThan(LAMP_REACH_M);
    assembly.setState(stateAt(SHAFT_PHASE));
    expect(named<DirectionalLight>('daylight').intensity).toBeGreaterThan(0);
  });

  it('disposes without errors', () => {
    const spare = runNow(createTunnelBoringMachineAssembly(resources, stateAt(OPENING_PHASE)));
    expect(() => spare.dispose()).not.toThrow();
  });
});
