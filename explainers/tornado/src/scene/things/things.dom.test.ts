import { afterEach, describe, expect, it } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { seededRandom } from '@core/random';
import { HOUSE_WIND_DEG, towardsBearing } from '../../model';
import type { PresetId, TornadoInputs } from '../../ids';
import { Homestead } from './homestead';
import { Pieces } from './house/pieces';
import { buildRoof } from './house/roof';
import { buildThings } from './index';
import type { Plank } from './planks';
import type { Thing } from './thing';
import { placeInYard } from './yard/places';
import { placesOf, plainContext, stateOf } from './things.testkit';

const FRAME = 1 / 30;
const LONG_ENOUGH = 400;

let things: readonly Thing[] = [];

function settle(thing: Thing): number {
  let frames = 0;
  while (frames < LONG_ENOUGH && thing.update(0, 0, FRAME)) frames += 1;
  return frames;
}

function homestead(gustKmh: number, stillness = false): Homestead {
  const built = new Homestead(plainContext({ stillness }));
  things = [built];
  built.take(stateOf({ preset: 'house', gustKmh }));
  return built;
}

afterEach(() => {
  things.forEach((thing) => thing.dispose());
  things = [];
});

describe('the homestead', () => {
  it('stands whole again when the wind is dragged back', () => {
    const stead = homestead(100);
    const whole = placesOf(stead.root);
    stead.take(stateOf({ preset: 'house', gustKmh: 335 }));
    expect(settle(stead)).toBeGreaterThan(10);
    expect(placesOf(stead.root)).not.toEqual(whole);
    stead.take(stateOf({ preset: 'house', gustKmh: 100 }));
    expect(settle(stead)).toBeLessThan(LONG_ENOUGH);
    expect(placesOf(stead.root)).toEqual(whole);
  });

  it('shows the same wreck from either side of a wind speed', () => {
    const stead = homestead(220);
    const arrived = placesOf(stead.root);
    stead.take(stateOf({ preset: 'house', gustKmh: 320 }));
    settle(stead);
    stead.take(stateOf({ preset: 'house', gustKmh: 220 }));
    settle(stead);
    placesOf(stead.root).forEach((value, at) => expect(value).toBeCloseTo(arrived[at], 3));
  });

  it('jumps to the new wind when nothing may move', () => {
    const stead = homestead(100, true);
    stead.take(stateOf({ preset: 'house', gustKmh: 255 }));
    expect(stead.update(0, 0, 0)).toBe(true);
    expect(stead.update(0, 0, 0)).toBe(false);
    const wreck = placesOf(stead.root);
    expect(placesOf(homestead(255).root)).toEqual(wreck);
  });

  it('turns the yard so that the front door looks south-east', () => {
    const [x, z] = placeInYard([0, 0]);
    const [doorX, doorZ] = placeInYard([0, 10]);
    expect(doorX - x).toBeGreaterThan(5);
    expect(doorZ - z).toBeGreaterThan(5);
    const [windX, windZ] = towardsBearing(HOUSE_WIND_DEG);
    const [gableX, gableZ] = placeInYard([10, 0]);
    expect((gableX - x) * windX + (gableZ - z) * windZ).toBeGreaterThan(9);
  });
});

describe('the roof', () => {
  it('lets no shingle stay behind when its boards fly', () => {
    const planks: Plank[] = [];
    const pieces = new Pieces();
    buildRoof(planks, pieces, seededRandom(3));
    const shingles = planks.filter(({ stuff }) => stuff === 'shingle');
    expect(shingles.length).toBeGreaterThan(400);
    shingles
      .filter(({ size }) => size[0] > 0.5)
      .forEach(({ piece, at }) =>
        expect(pieces.list[piece].failsKmh).toBeLessThanOrEqual(
          pieces.list[pieces.nearest('deck', at)].failsKmh,
        ),
      );
  });
});

describe('the things of the scene', () => {
  const shownIn = (change: Partial<TornadoInputs>) => {
    const state = stateOf(change);
    return things
      .filter((thing) => {
        thing.take(state);
        return thing.root.visible;
      })
      .map(({ root }) => root.name);
  };

  it.each<readonly [PresetId, string, boolean]>([
    ['house', 'homestead', true],
    ['funnel', 'homestead', false],
    ['spin', 'airRing', true],
    ['house', 'airRing', false],
    ['storm', 'windLadder', true],
    ['house', 'windLadder', false],
    ['funnel', 'roadside', true],
    ['spin', 'roadside', false],
    ['storm', 'radarTruck', false],
    ['inside', 'whirl', true],
    ['funnel', 'whirl', false],
  ])('in the view of %s %s is shown: %s', (preset, name, isShown) => {
    things = runNow(buildThings(plainContext()));
    expect(shownIn({ preset }).includes(name)).toBe(isShown);
  });

  it('rests while it is paused', () => {
    things = runNow(buildThings(plainContext()));
    shownIn({ preset: 'house' });
    things.forEach((thing) => {
      settle(thing);
      expect(thing.update(0, 0, FRAME)).toBe(false);
    });
  });
});
