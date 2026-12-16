import { InstancedMesh, Texture, Vector3 } from 'three';
import type { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState } from '../../../ids';
import { MOMENTS } from '../../../model/phases';
import { runAt } from '../../../model/run';
import { ResourceTracker } from '@core/scene/resources';
import type { PartContext } from '../context';
import { buildVehicles } from '.';

const FRAME = 1 / 60;
const AFTER_CATCH = 0.5;
const FOLDED = 0.5;

function stateAt(phase: number): AssemblyState {
  return {
    phase,
    playing: false,
    run: runAt(phase),
    view: { forces: false, path: false, arms: false, labels: true },
  };
}

function build() {
  const texture = new Texture();
  const context: PartContext = {
    materials: new MaterialLibrary(),
    textures: { dot: texture, glow: texture, shadow: texture } as SceneTextures,
    tracker: new ResourceTracker(),
    environment: texture,
    invalidate: () => {},
  };
  return runNow(buildVehicles(context));
}

function glowOf(root: Object3D, name: string): number[] {
  const values: number[] = [];
  root.getObjectByName(name)?.traverse((object) => {
    if (!(object instanceof InstancedMesh) || !object.instanceColor) return;
    if (object.material.type !== 'ShaderMaterial') return;
    values.push(...Array.from(object.instanceColor.array));
  });
  return values;
}

const view = { camera: new Vector3(), seconds: 1, playing: true };
const paused = { camera: new Vector3(), seconds: 1, playing: false };

describe('vehicles', () => {
  const unit = build();
  const part = (name: string) => unit.root.getObjectByName(name) as Object3D;

  it('shows the booster with its lit engines glowing during the landing burn', () => {
    unit.setState(stateAt(MOMENTS.threeEngines + 1));
    expect(isShown(part('booster'))).toBe(true);
    expect(isShown(part('ship'))).toBe(false);
    const glow = glowOf(unit.root, 'boosterEngines');
    expect(glow[0]).toBeGreaterThan(0);
    expect(glow[13 * 3]).toBe(0);
    expect(unit.update?.(FRAME, view)).toBe(true);
    expect(unit.update?.(FRAME, paused)).toBe(false);
  });

  it('keeps an afterglow in the centre bells just after the catch', () => {
    unit.setState(stateAt(MOMENTS.caught + AFTER_CATCH));
    const glow = glowOf(unit.root, 'boosterEngines');
    expect(glow[1]).toBeGreaterThan(0);
    expect(unit.update?.(FRAME, view)).toBe(false);
  });

  it('turns the ship flaps from deployed to stowed through the flip', () => {
    const flap = part('flapPivot');
    unit.setState(stateAt(MOMENTS.flipStart));
    expect(isShown(flap)).toBe(true);
    const deployed = flap.rotation.y;
    unit.setState(stateAt(MOMENTS.upright + 1));
    expect(Math.abs(flap.rotation.y - deployed)).toBeGreaterThan(FOLDED);
    expect(isShown(part('booster'))).toBe(false);
  });

  it('rests when no engine burns', () => {
    unit.setState(stateAt(MOMENTS.relight - 5));
    expect(unit.update?.(FRAME, view)).toBe(false);
  });
});
