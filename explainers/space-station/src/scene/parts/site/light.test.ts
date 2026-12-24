import { describe, expect, it } from 'vitest';
import { runAt } from '../../../model';
import { createSpaceUniforms } from '../space';
import { armWalkerAt } from './armWalker';
import { lampsOf } from './lamps';
import { createSiteLight, heatShare, lampPower } from './light';
import { tetheredWalkerAt } from './tetheredWalker';

const run = (phase: number) => runAt(phase, { radiatorTemperature: null, turning: 'story' });

describe('heatShare', () => {
  it('is whole while the loop runs and falls after the pump has died', () => {
    expect(heatShare(run(17).wings.port.glow)).toBeCloseTo(1, 1);
    expect(heatShare(run(80).wings.port.glow)).toBeLessThan(0.6);
  });
});

describe('the lamps', () => {
  it('are stronger at night and weaker under the long exposure of dawn', () => {
    expect(lampPower(run(92).orbit)).toBeGreaterThan(lampPower(run(82).orbit));
    expect(lampPower(run(95).orbit)).toBeLessThan(lampPower(run(92).orbit));
  });

  it('go out on the helmets when nobody is outside', () => {
    const space = createSpaceUniforms();
    const light = createSiteLight(space);
    const { phase, repair, orbit } = run(94.6);
    const moment = { phase, repair };
    light.update(orbit, [armWalkerAt(moment), tetheredWalkerAt(moment)], repair.walkers);
    const powers = lampsOf(space).uLampPlaceAndPower.value.map(({ w }) => w);
    expect(powers.slice(0, 2).every((power) => power > 0)).toBe(true);
    expect(powers.slice(2)).toEqual([0, 0]);
  });
});
