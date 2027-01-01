import { describe, expect, it } from 'vitest';
import {
  OPENING,
  REST_UNITS,
  RIDE_TOTAL_S,
  assemblyStateOf,
  ridePose,
  viewPose,
} from '../../model';
import { skyStateOf } from '../skyOf';
import { interiorAt } from './climb';

const FRAME_S = 1 / 60;
const SLOPES = { horizontal: 0.5, vertical: 0.34 };
const flat = () => 0;

const scene = assemblyStateOf(OPENING, REST_UNITS.storm);
const sky = skyStateOf(scene, false);
const end = viewPose(scene, SLOPES, flat);
const ride = Array.from({ length: Math.floor(RIDE_TOTAL_S / FRAME_S) }, (_, frame) => {
  const { position } = ridePose(frame * FRAME_S, scene, end, flat);
  return { seconds: frame * FRAME_S, position, inside: interiorAt(position, sky) };
});

describe('interiorAt', () => {
  it('is hollow all the way from the wall of the funnel to the top of the storm', () => {
    const inside = ride.filter(({ inside: own }) => own !== null);
    const [first, last] = [inside[0], inside[inside.length - 1]];
    expect(first.position[1]).toBeLessThan(600);
    expect(last.position[1]).toBeGreaterThan(sky.storm.topM - 1500);
    expect(inside.length).toBe(Math.round((last.seconds - first.seconds) / FRAME_S) + 1);
  });

  it('changes its light without a step', () => {
    const lights = ride.flatMap(({ inside }) => (inside ? [inside.light] : []));
    lights.slice(1).forEach((light, at) => expect(Math.abs(light - lights[at])).toBeLessThan(0.12));
  });

  it('is nowhere outside the funnel', () => {
    expect(interiorAt([900, 40, 0], sky)).toBeNull();
    expect(interiorAt(end.position, sky)).toBeNull();
  });

  it('shows the bright opening to a reader who stands inside', () => {
    const inside = assemblyStateOf({ ...OPENING, preset: 'inside' }, REST_UNITS.inside);
    const { position } = viewPose(inside, SLOPES, flat);
    const room = interiorAt(position, skyStateOf(inside, false));
    expect(room?.light).toBeGreaterThan(1);
    expect(room?.ceilingM).toBeLessThan(sky.storm.baseM + 100);
  });
});
