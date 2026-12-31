import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Line,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Points,
} from 'three';
import type { ColorRepresentation, Material, Vector3 } from 'three';
import type { AssemblyState, PartId } from '../../ids';
import { WORLD_PARTS } from '../../ids';
import type { SightId } from '../../ids';
import type { Compile, World } from '../worlds';

export class Anchors {
  readonly map: ReadonlyMap<PartId, Object3D>;

  constructor(sight: SightId, root: Group) {
    this.map = new Map(
      WORLD_PARTS[sight].map((part) => {
        const anchor = new Object3D();
        root.add(anchor);
        return [part, anchor];
      }),
    );
  }

  put(part: PartId, place: Vector3): void {
    this.map.get(part)?.position.copy(place);
  }
}

export function lines(
  points: readonly Vector3[],
  color: ColorRepresentation,
  opacity = 1,
): LineSegments {
  const material = new LineBasicMaterial({ color, transparent: opacity < 1, opacity });
  return new LineSegments(new BufferGeometry().setFromPoints([...points]), material);
}

export function path(points: readonly Vector3[], color: ColorRepresentation, opacity = 1): Line {
  const material = new LineBasicMaterial({ color, transparent: opacity < 1, opacity });
  return new Line(new BufferGeometry().setFromPoints([...points]), material);
}

export function setPath(line: Line, points: readonly Vector3[]): void {
  line.geometry.dispose();
  line.geometry = new BufferGeometry().setFromPoints([...points]);
}

const RGBA = 4;
const XYZ = 3;

export class Ribbon {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly across: number;
  private readonly positions: BufferAttribute;
  private readonly colors: BufferAttribute;

  constructor(along: number, across: number) {
    const count = along * across;
    this.across = across;
    this.positions = new BufferAttribute(new Float32Array(count * XYZ), XYZ);
    this.colors = new BufferAttribute(new Float32Array(count * RGBA), RGBA);
    const corners: number[] = [];
    for (let step = 0; step < along - 1; step += 1) {
      for (let row = 0; row < across - 1; row += 1) {
        const here = step * across + row;
        corners.push(here, here + 1, here + across, here + 1, here + across + 1, here + across);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('color', this.colors);
    geometry.setIndex(corners);
    const material = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
  }

  set(step: number, row: number, place: Vector3, [r, g, b]: readonly number[], light: number) {
    const index = step * this.across + row;
    this.positions.setXYZ(index, place.x, place.y, place.z);
    this.colors.setXYZW(index, r, g, b, light);
  }

  commit(): void {
    this.positions.needsUpdate = true;
    this.colors.needsUpdate = true;
  }
}

function disposeAll(root: Group): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh || object instanceof Line || object instanceof Points)) return;
    (object.geometry as BufferGeometry).dispose();
    [object.material as Material | Material[]].flat().forEach((material) => material.dispose());
  });
  root.removeFromParent();
}

export function worldOf(
  root: Group,
  anchors: Anchors,
  setState: (state: AssemblyState) => void,
): World {
  return {
    root,
    setState,
    update: () => false,
    labelAnchors: () => anchors.map,
    warmUp: (compile: Compile) => compile(root),
    dispose: () => disposeAll(root),
  };
}

export function rootNamed(name: string): Group {
  const root = new Group();
  root.name = name;
  return root;
}
