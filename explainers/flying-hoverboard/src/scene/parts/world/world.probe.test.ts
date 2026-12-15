import { describe, expect, it } from 'vitest';
import { InstancedMesh, Mesh } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import { buildWorld } from './index';

describe('probe', () => {
  it('builds', () => {
    const materials = new MaterialLibrary();
    const t0 = performance.now();
    const world = runNow(
      buildWorld({
        materials,
        textures: null as never,
        tracker: new ResourceTracker(),
        environment: null as never,
        invalidate: () => {},
      }),
    );
    const t1 = performance.now();
    let draws = 0;
    let tris = 0;
    let instances = 0;
    world.root.traverse((o) => {
      if (o instanceof Mesh) {
        draws += 1;
        const g = o.geometry;
        const n = g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
        const k = o instanceof InstancedMesh ? o.count : 1;
        if (o instanceof InstancedMesh) instances += o.count;
        tris += n * k;
        console.log(o.name, n, k);
      }
    });
    console.log({ ms: t1 - t0, draws, tris, instances });
    expect(draws).toBeLessThan(26);
    world.dispose();
  });
});
