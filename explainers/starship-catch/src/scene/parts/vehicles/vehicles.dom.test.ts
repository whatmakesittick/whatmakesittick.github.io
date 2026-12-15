import { InstancedMesh, Texture, Vector3 } from 'three';
import type { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import type { SceneTextures } from '@core/scene/textures';
import { BOOSTER_PART_IDS, SHIP_PART_IDS } from '../../../ids';
import type { AssemblyState } from '../../../ids';
import { MOMENTS } from '../../../model/phases';
import { runAt } from '../../../model/run';
import { ResourceTracker } from '@core/scene/resources';
import { viewInfo } from '../context';
import type { PartContext } from '../context';
import { buildVehicles } from '.';

const FRAME = 1 / 60;
const AFTER_CATCH = 0.5;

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

const view = viewInfo(200, new Vector3(), 1, true);
const paused = viewInfo(200, new Vector3(), 1, false);

describe('vehicles', () => {
  const unit = build();

  it('anchors every vehicle part', () => {
    [...BOOSTER_PART_IDS, ...SHIP_PART_IDS].forEach((id) =>
      expect(unit.anchors.get(id)).toBeDefined(),
    );
  });

  it('shows the booster with its lit engines glowing during the landing burn', () => {
    unit.setState(stateAt(MOMENTS.threeEngines + 1));
    expect(isShown(unit.anchors.get('gridFins') as Object3D)).toBe(true);
    expect(isShown(unit.anchors.get('ship') as Object3D)).toBe(false);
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
    const flap = unit.anchors.get('shipFlaps') as Object3D;
    unit.setState(stateAt(MOMENTS.flipStart));
    expect(isShown(flap)).toBe(true);
    const deployed = flap.getWorldPosition(new Vector3());
    unit.setState(stateAt(MOMENTS.upright + 1));
    const stowed = flap.getWorldPosition(new Vector3());
    expect(deployed.distanceTo(stowed)).toBeGreaterThan(1);
    expect(isShown(unit.anchors.get('booster') as Object3D)).toBe(false);
  });

  it('rests when no engine burns', () => {
    unit.setState(stateAt(MOMENTS.relight - 5));
    expect(unit.update?.(FRAME, view)).toBe(false);
  });
});
