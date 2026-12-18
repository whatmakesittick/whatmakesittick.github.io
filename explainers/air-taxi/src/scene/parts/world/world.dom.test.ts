import { Texture, Vector3 } from 'three';
import type { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import { flightAt } from '../../../model/flight';
import { DECK_VDX_M, DECK_VMR_M, VMR_WORLD_X } from '../../../model/scale';
import type { PartContext } from '../context';
import { buildWorld } from '.';

function contextOf(software: boolean): PartContext {
  return {
    materials: new MaterialLibrary(),
    textures: { dot: new Texture(), glow: new Texture(), shadow: new Texture() } as SceneTextures,
    tracker: new ResourceTracker(),
    environment: null,
    invalidate: () => undefined,
    scheme: 'dark',
    software,
  };
}

function instances(group: Mesh['parent']): number {
  let count = 0;
  group?.traverse((object) => {
    const mesh = object as Mesh & { count?: number; isInstancedMesh?: boolean };
    if (mesh.isInstancedMesh) count += mesh.count ?? 0;
  });
  return count;
}

describe('buildWorld', () => {
  const context = contextOf(false);
  const world = runNow(buildWorld(context));

  it('finds the decks, the road and the sea under the route', () => {
    expect(world.surfaceAt(0, 0)).toBe('deck');
    expect(world.groundHeightAt(0, 0)).toBe(DECK_VDX_M);
    expect(world.surfaceAt(VMR_WORLD_X, 0)).toBe('deck');
    expect(world.groundHeightAt(VMR_WORLD_X, 0)).toBe(DECK_VMR_M);
    expect(world.surfaceAt(3000, 0)).toBe('ground');
    expect(world.groundHeightAt(3000, 0)).toBe(0);
    expect(world.surfaceAt(3000, 9000)).toBe('water');
  });

  it('anchors both decks on their tops', () => {
    world.group.updateMatrixWorld(true);
    expect(world.vdxDeck.getWorldPosition(new Vector3()).y).toBeCloseTo(DECK_VDX_M);
    expect(world.vmrDeck.getWorldPosition(new Vector3()).x).toBeCloseTo(VMR_WORLD_X);
  });

  it('moves the vertiport label to the deck nearer the aircraft', () => {
    const label = world.labels.get('vertiport');
    world.update(new Vector3(), flightAt(10, 'allSix', 0), 1 / 60);
    world.group.updateMatrixWorld(true);
    expect(label?.getWorldPosition(new Vector3()).x).toBeCloseTo(0);
    world.update(new Vector3(), flightAt(160, 'allSix', 0), 1 / 60);
    world.group.updateMatrixWorld(true);
    expect(label?.getWorldPosition(new Vector3()).x).toBeCloseTo(VMR_WORLD_X);
  });

  it('stays still when paused and switches scheme', () => {
    expect(world.update(new Vector3(), flightAt(30, 'allSix', 0), 1 / 60)).toBe(false);
    world.setScheme('light');
    world.setScheme('dark');
  });

  it('halves the instances in software', () => {
    const soft = runNow(buildWorld(contextOf(true)));
    expect(instances(soft.group)).toBeLessThan(instances(world.group) * 0.6);
    soft.dispose();
  });

  it('disposes', () => {
    world.dispose();
    context.tracker.dispose();
    expect(world.group.parent).toBeNull();
  });
});
