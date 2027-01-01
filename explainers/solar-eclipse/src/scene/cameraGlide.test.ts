import type { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { easeInOutCubic, lerp } from '@core/math';
import { CameraGlide } from '@core/scene/cameraGlide';
import { DESKTOP, PHONE_PAGE } from '@core/scene/stages.testkit';
import type { AssemblyState, Inputs } from '../ids';
import { MOON_RADIUS, OPENING, assemblyStateOf } from '../model';
import { areaOf, poseOf } from './framing';
import { moonOnStage, vectorOf } from './stage';

const STEPS = 40;

function moonOf({ space }: AssemblyState, shareTrue: number): Vector3 {
  if (!space) throw new Error('Not in space');
  return vectorOf(moonOnStage(space, shareTrue));
}

describe('the glide of the camera in space', () => {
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
