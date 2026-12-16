import { describe, expect, it } from 'vitest';
import { InstancedMesh, Mesh } from 'three';
import type { BufferGeometry } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import { riverCentreZ, terrainHeightAt } from '../../../model/layout';
import { gorgeEnvironment } from './environment';
import { buildWorld } from './index';
import type { World } from './index';

const DRAW_CALLS = 25;
const TREES = 400;
const HEIGHT_TOLERANCE = 1;
const CLIFF_FACE: readonly [number, number] = [-70, -34];

function build(): World {
  const tracker = new ResourceTracker();
  return runNow(
    buildWorld({
      materials: new MaterialLibrary(),
      textures: null as never,
      tracker,
      environment: gorgeEnvironment(tracker),
      invalidate: () => {},
    }),
  );
}

function meshes(world: World): Mesh[] {
  const found: Mesh[] = [];
  world.root.traverse((object) => {
    if (object instanceof Mesh) found.push(object);
  });
  return found;
}

function worstHeightGap(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position');
  let worst = 0;
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const z = position.getZ(index);
    const offset = z - riverCentreZ(x);
    if (offset > CLIFF_FACE[0] && offset < CLIFF_FACE[1]) continue;
    worst = Math.max(worst, Math.abs(position.getY(index) - terrainHeightAt(x, z)));
  }
  return worst;
}

describe('buildWorld', () => {
  it('stays within the draw call and tree budgets', () => {
    const world = build();
    const all = meshes(world);
    const trees = all
      .filter((mesh) => mesh instanceof InstancedMesh && mesh.name.startsWith('trees'))
      .reduce((sum, mesh) => sum + (mesh as InstancedMesh).count, 0);
    expect(all.length).toBeLessThanOrEqual(DRAW_CALLS);
    expect(trees).toBeLessThanOrEqual(TREES);
    world.dispose();
  });

  it('follows terrainHeightAt away from the cliff face', () => {
    const world = build();
    const terrain = meshes(world).find((mesh) => mesh.name === 'terrain');
    expect(terrain).toBeDefined();
    expect(worstHeightGap(terrain!.geometry)).toBeLessThan(HEIGHT_TOLERANCE);
    world.dispose();
  });

  it('takes the wake and advances time without asking for frames', () => {
    const world = build();
    world.setWake({ spot: [120, 0], strength: 0.8, velocity: [6, 0], rim: [120, 0, 2.2] });
    expect(world.update(1 / 60)).toBeUndefined();
    expect(Object.keys(world.anchors)).toEqual(['gorge', 'takeOffPad', 'landingPlatform']);
    world.dispose();
    expect(world.root.parent).toBeNull();
  });
});
