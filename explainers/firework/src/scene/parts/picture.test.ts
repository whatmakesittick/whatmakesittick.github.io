import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { pictureAngle } from './picture';

const RADII = [8, 50, 85, 260];
const EYE = new Vector3(40, -100, 400);
const BURST = new Vector3(0, 190, 0);

describe('the small picture of the burst', () => {
  it('holds the whole burst from the eye below the water', () => {
    RADII.forEach((radius) => {
      const lens = new PerspectiveCamera(pictureAngle(radius, EYE.distanceTo(BURST)), 1, 1, 6000);
      lens.position.copy(EYE);
      lens.lookAt(BURST);
      lens.updateMatrixWorld();
      const [across, up] = [0, 1].map((column) =>
        new Vector3().setFromMatrixColumn(lens.matrixWorld, column).multiplyScalar(radius),
      );
      [across, up].forEach((reach) => {
        const edge = BURST.clone().add(reach).project(lens);
        expect(Math.max(Math.abs(edge.x), Math.abs(edge.y))).toBeLessThan(0.9);
      });
    });
  });

  it('stays a real angle when the eye is inside the burst', () => {
    [0, 5, 40].forEach((away) => {
      expect(pictureAngle(80, away)).toBeGreaterThan(90);
      expect(pictureAngle(80, away)).toBeLessThan(180);
    });
  });
});
