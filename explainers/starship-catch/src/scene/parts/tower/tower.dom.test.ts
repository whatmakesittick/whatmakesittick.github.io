import { Texture, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState } from '../../../ids';
import { ARMS, CATCH } from '../../../model/layout';
import { runAt } from '../../../model/run';
import { viewInfo } from '../context';
import type { PartContext } from '../context';
import { buildTower } from '.';

const OPEN_PHASE = 48;
const HANG_PHASE = 60;
const NEAR = new Vector3(200, 80, 200);
const FAR = new Vector3(20000, 3000, 0);
const FRAME = 0.016;

function stateAt(phase: number, playing = false, arms = false): AssemblyState {
  return {
    phase,
    playing,
    run: runAt(phase),
    view: { forces: false, path: false, arms, labels: true },
  };
}

function build() {
  const tracker = new ResourceTracker();
  const context: PartContext = {
    materials: new MaterialLibrary(),
    textures: {} as SceneTextures,
    tracker,
    environment: new Texture(),
    invalidate: () => {},
  };
  return { unit: runNow(buildTower(context)), tracker };
}

describe('tower unit', () => {
  const { unit, tracker } = build();
  const world = (name: string) => {
    const object = unit.root.getObjectByName(name);
    unit.root.updateMatrixWorld(true);
    return object;
  };

  it('anchors its five parts', () => {
    ['tower', 'carriage', 'arms', 'catchBeams', 'launchMount'].forEach((id) =>
      expect(unit.anchors.has(id as never)).toBe(true),
    );
  });

  it('opens the arms before the catch and closes them on the beam', () => {
    unit.setState(stateAt(OPEN_PHASE));
    expect(world('arm1')?.rotation.y).toBeCloseTo(-ARMS.openAngle, 6);
    expect(world('arm-1')?.rotation.y).toBeCloseTo(ARMS.openAngle, 6);
    unit.setState(stateAt(HANG_PHASE));
    expect(world('arm1')?.rotation.y).toBeCloseTo(0, 6);
    expect(world('carriage')?.position.y).toBe(CATCH.boosterBeamTop);
    const tip = new Vector3(ARMS.length, 0, -ARMS.width / 2);
    world('arm1')?.localToWorld(tip);
    expect(tip.z).toBeCloseTo(ARMS.hingeZ - ARMS.width / 2, 6);
  });

  it('draws still frames unless playing or swapping the far tower', () => {
    unit.setState(stateAt(HANG_PHASE, false, true));
    expect(unit.update?.(FRAME, viewInfo(200, NEAR, 1, false))).toBe(false);
    expect(unit.update?.(FRAME, viewInfo(20000, FAR, 1, false))).toBe(true);
    expect(unit.update?.(FRAME, viewInfo(20000, FAR, 1, false))).toBe(false);
    unit.setState(stateAt(HANG_PHASE, true));
    expect(unit.update?.(FRAME, viewInfo(200, NEAR, 1, false))).toBe(true);
    tracker.dispose();
  });
});
