import { Group, PerspectiveCamera, Points, Vector3 } from 'three';
import type { WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ResourceTracker } from '@core/scene/resources';
import type { PartContext } from './context';
import { createPicture, createPictureFrame, pictureAngle } from './picture';

const RADII = [8, 50, 85, 260];
const EYE = new Vector3(40, -100, 400);
const BURST = new Vector3(0, 190, 0);

function pictureOf(subject: Group) {
  const render = vi.fn();
  const renderer = { render, getRenderTarget: () => null, setRenderTarget: () => {} };
  const context = { tracker: new ResourceTracker() } as unknown as PartContext;
  const picture = createPicture(context, createPictureFrame(subject), 8);
  const take = (frames: number) => {
    render.mockClear();
    for (let frame = 0; frame < frames; frame += 1) {
      picture.take(renderer as unknown as WebGLRenderer, EYE);
    }
    return render.mock.calls.length;
  };
  return { take };
}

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

  it('is taken in every frame while stars burn, and once more when they are gone', () => {
    const [stars, burst] = [new Points(), new Group()];
    burst.add(stars);
    const { take } = pictureOf(new Group().add(burst));
    expect(take(5)).toBe(5);
    burst.visible = false;
    expect(take(5)).toBe(1);
    expect(take(5)).toBe(0);
    burst.visible = true;
    expect(take(5)).toBe(5);
  });

  it('is cleared once before there is a burst at all', () => {
    expect(pictureOf(new Group()).take(5)).toBe(1);
  });

  it('stays a real angle when the eye is inside the burst', () => {
    [0, 5, 40].forEach((away) => {
      expect(pictureAngle(80, away)).toBeGreaterThan(90);
      expect(pictureAngle(80, away)).toBeLessThan(180);
    });
  });
});
