import { describe, expect, it } from 'vitest';
import type { TornadoInputs } from '../ids';
import { OPENING, REST_UNITS, assemblyStateOf, unitOf } from '../model';
import { ladderless, skyStateOf } from './skyOf';

const WITH_AIR = { ...OPENING.view, air: true };

function skyOf(change: Partial<TornadoInputs>, stillness = false, ride: number | null = null) {
  const inputs = { ...OPENING, ...change };
  return skyStateOf(assemblyStateOf(inputs, REST_UNITS[inputs.preset], ride), stillness);
}

describe('skyStateOf', () => {
  it('flashes inside the tornado and on the way up, but never when nothing may move', () => {
    expect(skyOf({ preset: 'inside' }).storm.flashes).toBe(1);
    expect(skyOf({ preset: 'funnel' }).storm.flashes).toBe(0);
    expect(skyOf({}, false, 8.5).storm.flashes).toBe(1);
    expect(skyOf({}, false, 1).storm.flashes).toBe(0);
    expect(skyOf({ preset: 'inside' }, true).storm.flashes).toBe(0);
  });

  it('shows the air only when the reader asks for it', () => {
    expect(skyOf({}).air).toEqual({ warm: 0, cool: 0, ring: 0, sinking: 0 });
    const { warm, cool, ring } = skyOf({ view: WITH_AIR }).air;
    expect(Math.min(warm, cool, ring)).toBeGreaterThan(0);
  });

  it('leaves the band of strongest wind to the ring of air in the chapter on spin', () => {
    expect(skyOf({ preset: 'spin', view: WITH_AIR }).air.ring).toBe(0);
  });

  it('parts the funnel only where the model knows several vortices', () => {
    expect(skyOf({ preset: 'inside' }).funnel.split).toBe(0);
    expect(skyOf({ preset: 'inside', stand: 'compare', record: 'elReno' }).funnel.split).toBe(1);
  });

  it('hangs dark rain behind the rope and lifts it again at the end', () => {
    const at = (units: number) =>
      skyStateOf(assemblyStateOf({ ...OPENING, held: false }, units), false).storm.curtain;
    expect(skyOf({}).storm.curtain).toBe(0);
    expect(at(unitOf('rope'))).toBeGreaterThan(0.9);
    expect(at(100)).toBeLessThan(at(unitOf('rope')));
  });

  it('lets the light return once the tornado has gone', () => {
    const late = assemblyStateOf({ ...OPENING, held: false }, unitOf('rope') + 20);
    expect(skyStateOf(late, false).storm.clearing).toBeGreaterThan(0);
    expect(skyOf({}).storm.clearing).toBe(0);
  });
});

describe('the air in each view', () => {
  const airIn = (preset: TornadoInputs['preset']) => skyOf({ preset, view: WITH_AIR }).air;

  it('keeps the warm air out of the picture of the funnel', () => {
    expect(airIn('funnel').warm).toBe(0);
    expect(airIn('spin').warm).toBeGreaterThan(0);
  });

  it('lets the sinking air go as the tornado turns into a rope', () => {
    const at = (units: number) =>
      skyStateOf(assemblyStateOf({ ...OPENING, view: WITH_AIR, held: false }, units), false).air
        .sinking;
    expect(at(0)).toBe(0);
    expect(airIn('funnel').sinking).toBeGreaterThan(0.9);
    expect(at(99)).toBeLessThan(0.1);
  });
});

describe('the end of the rope', () => {
  const at = (units: number) =>
    skyStateOf(assemblyStateOf({ ...OPENING, held: false }, units), false).funnel;

  it('opens a gap while both ends can still be seen', () => {
    expect(at(unitOf('rope')).broken).toBe(0);
    const torn = Array.from({ length: 60 }, (_, step) => at(88 + step * 0.2)).filter(
      ({ broken, body }) => broken > 0.6 && body > 0.9,
    );
    expect(torn.length).toBeGreaterThan(0);
    expect(at(100).body).toBe(0);
  });
});

describe('the chapter on spin', () => {
  it('lets the wall cloud sink as the ring is drawn in', () => {
    const wall = (ringM: number) => skyOf({ preset: 'spin', ringM }).storm.wall;
    expect(wall(230)).toBeGreaterThan(wall(1000) + 0.3);
  });
});

describe('ladderless', () => {
  const onRide = (ride: number | null) =>
    ladderless(assemblyStateOf(OPENING, REST_UNITS.storm, ride)).air.ladder;

  it('keeps the arrows of the wind out of the ride until the storm is seen from above', () => {
    expect(onRide(null)).toBe(true);
    expect(onRide(4)).toBe(false);
    expect(onRide(11)).toBe(true);
  });
});
