import { Quaternion, Vector3 } from 'three';
import type { Camera } from 'three';

export const STILL_DISTANCE_SQ = 1e-10;
const STILL_ANGLE = 1e-6;

export class CameraWatch {
  private readonly position = new Vector3();
  private readonly rotation = new Quaternion();

  moved({ position, quaternion }: Camera): boolean {
    const moved =
      position.distanceToSquared(this.position) > STILL_DISTANCE_SQ ||
      quaternion.angleTo(this.rotation) > STILL_ANGLE;
    this.position.copy(position);
    this.rotation.copy(quaternion);
    return moved;
  }
}
