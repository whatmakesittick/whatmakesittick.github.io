import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  SphereGeometry,
} from 'three';
import type { Material, Vector3 } from 'three';
import type { PartId } from '../../ids';

export class PlaceholderKit {
  readonly root = new Group();
  readonly anchors = new Map<PartId, Object3D>();

  constructor(name: string) {
    this.root.name = name;
  }

  colour(color: string, opacity = 1): MeshBasicMaterial {
    const transparent = opacity < 1;
    return new MeshBasicMaterial({ color, opacity, transparent, depthWrite: !transparent });
  }

  ball(radius: number, material: Material, parent: Object3D = this.root): Mesh {
    const mesh = new Mesh(new SphereGeometry(radius, 48, 32), material);
    parent.add(mesh);
    return mesh;
  }

  line(points: readonly Vector3[], color: string, opacity = 1, parent: Object3D = this.root): Line {
    const material = new LineBasicMaterial({ color, opacity, transparent: opacity < 1 });
    const line = new Line(new BufferGeometry().setFromPoints([...points]), material);
    parent.add(line);
    return line;
  }

  segments(positions: readonly number[], color: string, parent: Object3D = this.root): void {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    parent.add(new LineSegments(geometry, new LineBasicMaterial({ color: new Color(color) })));
  }

  anchor(part: PartId, parent: Object3D = this.root, x = 0, y = 0, z = 0): Object3D {
    const anchor = new Object3D();
    anchor.position.set(x, y, z);
    parent.add(anchor);
    this.anchors.set(part, anchor);
    return anchor;
  }

  compile(compile: (object: Object3D) => void): void {
    this.root.traverse((object) => {
      if (object instanceof Mesh || object instanceof Line) compile(object);
    });
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((object) => {
      if (!(object instanceof Mesh || object instanceof Line)) return;
      const drawn = object as Mesh<BufferGeometry, Material>;
      drawn.geometry.dispose();
      drawn.material.dispose();
    });
  }
}
