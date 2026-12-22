import { BoxGeometry, Group, LineSegments, Mesh, MeshBasicMaterial, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { compileHidden } from './warmUp';

function hiddenMesh(material: MeshBasicMaterial | MeshBasicMaterial[]): Mesh {
  const mesh = new Mesh(new BoxGeometry(), material);
  mesh.visible = false;
  return mesh;
}

function compiled(root: Object3D): Object3D[] {
  const seen: Object3D[] = [];
  compileHidden(root, (object) => seen.push(object));
  return seen;
}

describe('warm-up of hidden parts', () => {
  it('compiles hidden drawables and skips shown ones and plain groups', () => {
    const root = new Group();
    const shown = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    const hidden = hiddenMesh(new MeshBasicMaterial());
    const layered = hiddenMesh([new MeshBasicMaterial(), new MeshBasicMaterial()]);
    const inside = new LineSegments(new BoxGeometry());
    const closed = new Group();
    closed.visible = false;
    closed.add(inside, new Object3D());
    root.add(shown, hidden, layered, closed);
    expect(compiled(root)).toEqual([hidden, layered, inside]);
  });

  it('compiles each material once', () => {
    const material = new MeshBasicMaterial();
    const first = hiddenMesh(material);
    expect(compiled(new Group().add(first, hiddenMesh(material)))).toEqual([first]);
  });
});
