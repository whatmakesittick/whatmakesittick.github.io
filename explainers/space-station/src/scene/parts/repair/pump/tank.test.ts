import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { tankPose } from './tank';

const placeOf = (fill: number) => new Vector3().setFromMatrixPosition(tankPose(fill).plate);

describe('tankPose', () => {
  it('leaves everything in place at the usual amount', () => {
    const { bellows, plate, liquid } = tankPose(1);
    const point = new Vector3(0.2, 0.4, 0.3);
    [bellows, plate, liquid].forEach((bone) =>
      expect(point.clone().applyMatrix4(bone).distanceTo(point)).toBeLessThan(1e-9),
    );
  });

  it('pushes the plate against the bellows when the ammonia swells', () => {
    expect(placeOf(1.12).x).toBeLessThan(0);
    expect(placeOf(0.88).x).toBeGreaterThan(0);
  });

  it('keeps the liquid in touch with the plate', () => {
    const face = new Vector3(0.286, 0.42, 0.35);
    const { plate, liquid } = tankPose(1.12);
    const apart = face.clone().applyMatrix4(plate).distanceTo(face.clone().applyMatrix4(liquid));
    expect(apart).toBeLessThan(1e-3);
  });
});
