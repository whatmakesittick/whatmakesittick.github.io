import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { easeInOutCubic, lerp } from '@core/math';
import type { AssemblyState, Inputs } from '../ids';
import { MOON_RADIUS, OPENING, assemblyStateOf } from '../model';
import { CameraGlide } from './cameraGlide';
import type { GlidePose } from './cameraGlide';
import { areaOf, poseOf } from './framing';
import { moonOnStage, vectorOf } from './stage';
import { DESKTOP, PHONE_PAGE } from './stages.testkit';

const STEPS = 40;

function pose(
  position: readonly number[],
  target: readonly number[] = [0, 0, 0],
  zoom = 1,
): GlidePose {
  return { position: new Vector3(...position), target: new Vector3(...target), zoom };
}

const HERE = pose([0, 10, 200], [0, 4, 0], 3);
const THERE = pose([-30, 0, 20]);

function moonOf({ space }: AssemblyState, shareTrue: number): Vector3 {
  if (!space) throw new Error('Not in space');
  return vectorOf(moonOnStage(space, shareTrue));
}

describe('the glide of the camera', () => {
  it('starts where the camera is and ends at the goal', () => {
    const glide = new CameraGlide(HERE, THERE, 1);
    const start = glide.towards(THERE, 0);
    expect(start.position.distanceTo(HERE.position)).toBeLessThan(1e-6);
    expect(start.target.distanceTo(HERE.target)).toBeLessThan(1e-6);
    expect(start.zoom).toBeCloseTo(HERE.zoom);
    expect(glide.arrived).toBe(false);
    expect(glide.towards(THERE, 1)).toBe(THERE);
    expect(glide.arrived).toBe(true);
  });

  it('meets a goal that moves on the way', () => {
    const glide = new CameraGlide(HERE, THERE, 1);
    glide.towards(THERE, 0.5);
    const moved = pose([-30, 40, 20], [0, 40, 0]);
    const almost = glide.towards(moved, 0.49);
    expect(almost.position.distanceTo(moved.position)).toBeLessThan(0.1);
    expect(glide.towards(moved, 0.02)).toBe(moved);
  });

  it('turns the head without moving the feet', () => {
    const from = pose([0, 7, 0], [0, 107, -20]);
    const to = pose([0, 7, 0], [100, 7, 0]);
    const glide = new CameraGlide(from, to, 1, 'position');
    for (let step = 1; step < 10; step += 1) {
      const { position, target } = glide.towards(to, 0.1);
      expect(position.distanceTo(from.position)).toBeLessThan(1e-9);
      expect(target.distanceTo(position)).toBeGreaterThan(99);
    }
  });

  const near: Inputs = { ...OPENING };
  const far: Inputs = { ...OPENING, distance: 'true' };
  const track: Inputs = { ...OPENING, preset: 'track' };
  const marker: Inputs = { ...OPENING, probeKm: 500 };
  it.each([
    ['near to true to scale', near, far],
    ['true to scale to near', far, near],
    ['the shadow to the track', near, track],
    ['the track to true to scale', track, far],
    ['the shadow to the marker', near, marker],
  ])('keeps out of the Moon and the Earth from %s', (_name, one, other) => {
    [DESKTOP, PHONE_PAGE].map(areaOf).forEach((area) =>
      [14, 30, 50, 80].forEach((unit) => {
        const [before, after] = [one, other].map((inputs) => assemblyStateOf(inputs, unit));
        const goal = poseOf(after, area);
        const glide = new CameraGlide(poseOf(before, area), goal, 1);
        const shares = [before, after].map(({ view }) => Number(view === 'far'));
        for (let step = 1; step <= STEPS; step += 1) {
          const { position } = glide.towards(goal, 1 / STEPS);
          expect(position.length()).toBeGreaterThan(1.02);
          [step / STEPS, easeInOutCubic(step / STEPS)].forEach((share) => {
            const moon = moonOf(after, lerp(shares[0], shares[1], share));
            expect(position.distanceTo(moon)).toBeGreaterThan(1.1 * MOON_RADIUS);
          });
        }
      }),
    );
  });
});
