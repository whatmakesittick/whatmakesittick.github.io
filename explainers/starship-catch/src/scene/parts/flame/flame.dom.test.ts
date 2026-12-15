import { PointLight, Texture, Vector3 } from 'three';
import type { Object3D } from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState } from '../../../ids';
import { MOMENTS } from '../../../model/phases';
import { runAt } from '../../../model/run';
import { viewInfo } from '../context';
import type { PartContext } from '../context';
import { buildFlame } from '.';

const FALL_PHASE = 10;
const STEER_PHASE = 52;
const ORBIT_PHASE = 69;
const SETTLED_PHASE = 68.8;
const DUST_GONE_SECONDS = 10.5;
const FRAME = 1 / 60;

function stateAt(phase: number): AssemblyState {
  return {
    phase,
    playing: false,
    run: runAt(phase),
    view: { forces: false, path: false, arms: false, labels: true },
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

function lights(root: Object3D): PointLight[] {
  const found: PointLight[] = [];
  root.traverse((object) => {
    if (object instanceof PointLight) found.push(object);
  });
  return found;
}

describe('flame unit', () => {
  const tracker = new ResourceTracker();
  const texture = new Texture();
  const context: PartContext = {
    materials: new MaterialLibrary(),
    textures: { dot: texture, glow: texture, shadow: texture, dispose: () => {} } as SceneTextures,
    tracker,
    environment: texture,
    invalidate: () => {},
  };
  const unit = runNow(buildFlame(context));
  const camera = new Vector3(200, 100, 200);
  const step = (seconds: number, playing = true) =>
    unit.update?.(FRAME, viewInfo(300, camera, seconds, playing));

  afterAll(() => tracker.dispose());

  it('anchors the plume label under the flame', () => {
    const anchor = unit.anchors.get('plume');
    expect(anchor).toBeDefined();
    unit.setState(stateAt(STEER_PHASE));
    expect(shownInWorld(anchor as Object3D)).toBe(true);
    unit.setState(stateAt(FALL_PHASE));
    expect(shownInWorld(anchor as Object3D)).toBe(false);
  });

  it('burns only while engines are lit and keeps both lights in the scene', () => {
    unit.setState(stateAt(MOMENTS.relight + 1));
    const burning = lights(unit.root);
    expect(burning).toHaveLength(2);
    expect(burning[0].intensity).toBeGreaterThan(0);
    unit.setState(stateAt(FALL_PHASE));
    const dark = lights(unit.root);
    expect(dark).toHaveLength(2);
    dark.forEach((lamp) => expect(lamp.intensity).toBe(0));
  });

  it('poses the plume with the vehicle at two phases', () => {
    unit.setState(stateAt(STEER_PHASE));
    const anchor = unit.anchors.get('plume') as Object3D;
    unit.root.updateMatrixWorld(true);
    const low = anchor.getWorldPosition(new Vector3());
    unit.setState(stateAt(MOMENTS.threeEngines));
    unit.root.updateMatrixWorld(true);
    const high = anchor.getWorldPosition(new Vector3());
    expect(high.y).toBeGreaterThan(low.y + 100);
  });

  it('animates while burning and rests once the dust settles', () => {
    unit.setState(stateAt(STEER_PHASE));
    expect(step(1)).toBe(true);
    expect(step(1, false)).toBe(false);
    unit.setState(stateAt(MOMENTS.caught + 1));
    expect(step(2)).toBe(true);
    unit.setState(stateAt(MOMENTS.caught + DUST_GONE_SECONDS));
    expect(step(3)).toBe(false);
    unit.setState(stateAt(SETTLED_PHASE));
    expect(step(4)).toBe(false);
    unit.setState(stateAt(ORBIT_PHASE));
    expect(step(5)).toBe(false);
  });
});
