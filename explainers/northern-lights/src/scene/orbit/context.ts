import type { Matrix3, Matrix4, Vector2, Vector3 } from 'three';
import type { MeshContext } from '@core/scene/meshes';
import type { WorldResources } from '../worlds';

export interface Shared {
  readonly [name: string]: { value: unknown };
  readonly uView: { value: Vector2 };
  readonly uEye: { value: Vector3 };
  readonly uClip: { value: Matrix4 };
  readonly uBack: { value: Matrix3 };
  readonly uPixel: { value: number };
  readonly uPicture: { value: unknown };
}

export interface OrbitContext extends MeshContext, Omit<WorldResources, 'materials'> {
  readonly shared: Shared;
}
