import { describe, expect, it } from 'vitest';
import { earthTurn } from '../model/layout';
import { DrawnSky, Level, RouteTurn, settled } from './motions';
import type { Motion } from './motions';

const FRAME_S = 0.05;

function secondsUntilRest(motion: Motion): number {
  let seconds = FRAME_S;
  while (motion.advance(FRAME_S)) seconds += FRAME_S;
  return seconds;
}

describe('motions', () => {
  it('settles on its target', () => {
    expect(settled(0, 10, 0.1, 0.2, 0.01)).toBeGreaterThan(0);
    expect(settled(9.995, 10, 0.1, 0.2, 0.01)).toBe(10);
  });

  it('moves a level evenly', () => {
    const level = new Level(0, 0.5);
    level.target = 1;
    level.advance(0.25);
    expect(level.value).toBeCloseTo(0.5);
    expect(secondsUntilRest(level)).toBeLessThan(0.5);
    expect(level.value).toBe(1);
  });

  it('follows the slider closely and glides over long jumps', () => {
    const sky = new DrawnSky(0);
    sky.aim(5);
    expect(sky.links).toBe(1);
    secondsUntilRest(sky);
    expect(sky.seconds).toBe(5);
    sky.aim(120);
    sky.advance(0.3);
    expect(sky.links).toBe(0);
    secondsUntilRest(sky);
    expect(sky.seconds).toBe(120);
    expect(sky.links).toBe(1);
  });

  it('hides the trip while the earth turns', () => {
    const turn = new RouteTurn('ocean');
    expect(turn.trip).toBe(1);
    turn.aim('near');
    turn.advance(0.1);
    expect(turn.route).toBe('ocean');
    turn.advance(0.4);
    expect(turn.trip).toBe(0);
    expect(turn.route).toBe('near');
    secondsUntilRest(turn);
    expect(turn.trip).toBe(1);
    turn.ground.toArray().forEach((part, axis) => {
      expect(part).toBeCloseTo(earthTurn('near')[axis]);
    });
  });
});
