import { BoxGeometry, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from './materials';
import { finishMesh, meshOf, registered } from './meshes';
import { ResourceTracker } from './resources';

const FINISH = { color: '#ff0000' };

function scene() {
  const tracked: unknown[] = [];
  const tracker = new ResourceTracker();
  const track = tracker.track.bind(tracker);
  tracker.track = (resource) => {
    tracked.push(resource);
    return track(resource);
  };
  return { materials: new MaterialLibrary<'arm' | 'leg'>(), tracker, tracked };
}

describe('part meshes', () => {
  it('tracks the geometry of a mesh', () => {
    const context = scene();
    const geometry = new BoxGeometry();
    const material = new MeshBasicMaterial();
    const mesh = meshOf(context, geometry, material);
    expect(mesh.geometry).toBe(geometry);
    expect(mesh.material).toBe(material);
    expect(context.tracked).toEqual([geometry]);
  });

  it('takes the material of a finish from the library', () => {
    const context = scene();
    const mesh = finishMesh(context, new BoxGeometry(), 'arm', FINISH);
    expect(mesh.material).toBe(context.materials.get('arm', FINISH));
  });

  it('registers and tracks an own material of a group', () => {
    const context = scene();
    const material = registered(context, 'leg', new MeshBasicMaterial());
    expect(context.materials.groupOf(material)).toBe('leg');
    expect(context.tracked).toEqual([material]);
  });
});
