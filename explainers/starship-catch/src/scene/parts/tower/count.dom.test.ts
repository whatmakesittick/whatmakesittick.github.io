import { InstancedMesh, Mesh, Points, Texture } from 'three';
import { it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import { runAt } from '../../../model/run';
import { buildTower } from '.';

it('counts', () => {
  const context = {
    materials: new MaterialLibrary(),
    textures: {} as SceneTextures,
    tracker: new ResourceTracker(),
    environment: new Texture(),
    invalidate: () => {},
  };
  const t0 = performance.now();
  const steps = buildTower(context);
  let longest = 0;
  let s = steps.next();
  let last = performance.now();
  while (!s.done) {
    const now = performance.now();
    longest = Math.max(longest, now - last);
    last = now;
    s = steps.next();
  }
  console.log('build ms', (performance.now() - t0).toFixed(1), 'longest step', longest.toFixed(1));
  const unit = s.value;
  unit.setState({
    phase: 60,
    playing: false,
    run: runAt(60),
    view: { forces: false, path: false, arms: false, labels: true },
  });
  let calls = 0,
    tris = 0;
  const rows: string[] = [];
  unit.root.traverseVisible((o) => {
    if (o instanceof Points) {
      calls++;
      return;
    }
    if (!(o instanceof Mesh)) return;
    const g = o.geometry;
    const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const k = o instanceof InstancedMesh ? o.count : 1;
    calls++;
    tris += n * k;
    rows.push(`${o.name || o.parent?.name} ${n}x${k}`);
  });
  console.log('calls', calls, 'tris', tris);
  console.log(rows.join('\n'));
});
