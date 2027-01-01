import { Matrix4, Vector3 } from 'three';
import type { Vector2 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { PHONE_PAGE } from '@core/scene/stages.testkit';
import type { Inputs } from '../../ids';
import { CHURCHILL, NIGHT_ENERGY_STEP, OPENING, assemblyStateOf } from '../../model';
import { cameraFor } from '../framing.testkit';
import { lightOnGround } from '../ground/skyLight';
import { earthToGround, siteOn } from '../stage';
import { createAurora } from '.';
import type { Aurora } from '.';

const renderer = {
  render: vi.fn(),
  getRenderTarget: () => null,
  setRenderTarget: vi.fn(),
  getDrawingBufferSize: (into: Vector2) => into.set(390, 331),
};

const stateAt = (unit: number, change: Partial<Inputs> = {}) =>
  assemblyStateOf({ ...OPENING, ...change }, unit, false);

let aurora: Aurora;

function open(unit = 52, stillness = true, change: Partial<Inputs> = {}): Aurora {
  aurora = runNow(createAurora({ software: true, small: true, stillness }, stateAt(unit, change)));
  return aurora;
}

function drawAt(unit: number, change: Partial<Inputs> = {}): number {
  const before = renderer.render.mock.calls.length;
  const state = stateAt(unit, change);
  aurora.draw(renderer, cameraFor(state, PHONE_PAGE), earthToGround(state.place.site).invert());
  return renderer.render.mock.calls.length - before;
}

const above = siteOn(CHURCHILL);

function lightAt(unit: number, change: Partial<Inputs> = {}) {
  aurora.setState(stateAt(unit, change));
  return lightOnGround(aurora, above, above);
}

afterEach(() => {
  aurora.dispose();
  vi.clearAllMocks();
});

describe('the aurora', () => {
  it('says whether its paths moved', () => {
    open();
    expect(aurora.setState(stateAt(52))).toBe(false);
    expect(aurora.setState(stateAt(52.5))).toBe(true);
    expect(aurora.setState(stateAt(52.5, { filter: 'red' }))).toBe(false);
  });

  it('draws its pictures again only when something changed', () => {
    open();
    expect(drawAt(52)).toBeGreaterThan(1);
    expect(drawAt(52)).toBe(0);
    aurora.setState(stateAt(53));
    expect(drawAt(53)).toBeGreaterThan(1);
    expect(drawAt(53, { standKm: 300 })).toBeGreaterThan(1);
    expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(null);
  });

  it('lights the snow green in the breakup and hardly before it', () => {
    open();
    const [quiet, bright] = [lightAt(5), lightAt(52)];
    expect(bright.g).toBeGreaterThan(4 * quiet.g);
    expect(bright.g).toBeGreaterThan(2 * bright.r);
    expect(quiet.g).toBeGreaterThan(0);
  });

  it('lights from the side where it stands', () => {
    open();
    lightAt(52);
    const facing = (east: number, south: number) =>
      lightOnGround(
        aurora,
        above,
        new Vector3(east, 0.2, south)
          .normalize()
          .transformDirection(new Matrix4().copy(earthToGround(CHURCHILL)).invert()),
      ).g;
    expect(facing(0, -1)).toBeGreaterThan(facing(0, 1));
  });

  it('shows one colour behind a filter', () => {
    open();
    const { r, g } = lightAt(47, { filter: 'red' });
    expect(r).toBeGreaterThan(5 * g);
  });

  it('eases a change of the light, and jumps when the reader wants stillness', () => {
    open(47, false);
    const green = lightOnGround(aurora, above, above).g;
    const wanted = (share: number) => share * green;
    aurora.setState(stateAt(47, { filter: 'red' }));
    expect(lightOnGround(aurora, above, above).g).toBeCloseTo(green);
    expect(aurora.advance(0.15, false)).toBe(true);
    expect(lightOnGround(aurora, above, above).g).toBeLessThan(wanted(0.7));
    expect(aurora.advance(1, false)).toBe(true);
    expect(aurora.advance(1, false)).toBe(false);
    const { r, g } = lightOnGround(aurora, above, above);
    expect(r).toBeGreaterThan(5 * g);
    aurora.dispose();
    open(47);
    aurora.setState(stateAt(47, { filter: 'red' }));
    expect(aurora.advance(0.1, false)).toBe(false);
  });

  it('draws the shimmer again only while the clock runs', () => {
    open(47, false);
    drawAt(47);
    expect(aurora.advance(0.1, false)).toBe(false);
    expect(drawAt(47)).toBe(0);
    aurora.advance(0.1, true);
    expect(drawAt(47)).toBeGreaterThan(0);
  });

  it('shows the same sky when the reader picks the energy that is there already', () => {
    open(47);
    const before = lightAt(47).toArray();
    expect(lightAt(47, { energyStep: NIGHT_ENERGY_STEP }).toArray()).toEqual(before);
    expect(lightAt(47, { energyStep: 0 }).toArray()).not.toEqual(before);
  });

  it('smears the folds when the camera stays open for long', () => {
    open(60);
    const change = { preset: 'watch', exposureStep: 6 } as const;
    expect(aurora.setState(stateAt(60, change))).toBe(true);
    expect(drawAt(60, change)).toBeGreaterThan(1);
  });

  it('stands all round the pole in a storm', () => {
    open(52, true, { sight: 'orbit', preset: 'ring' });
    const change = { sight: 'orbit', preset: 'ring', kp: 9 } as const;
    expect(aurora.setState(stateAt(52, change))).toBe(true);
    expect(aurora.setState(stateAt(52, { ...change, kp: 5 }))).toBe(true);
    expect(aurora.setState(stateAt(52, { ...change, kp: 5 }))).toBe(false);
  });

  it('compiles its passes ahead of the first frame', () => {
    open();
    const compile = vi.fn();
    aurora.warmUp(renderer, compile);
    expect(compile.mock.calls.length).toBeGreaterThan(5);
    expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(null);
  });
});
