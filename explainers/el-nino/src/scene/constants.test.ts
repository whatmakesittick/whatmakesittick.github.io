import { describe, expect, it } from 'vitest';
import { BOUNDARY_C, DEEP_C, waterTemperature } from '../model/water';
import { WATER_FADE } from './constants';

const LAYER_M = 90;
const SURFACE_C = 28;

describe('the water colours of the shader', () => {
  it('fade below the border like the model', () => {
    const colder = waterTemperature(LAYER_M + WATER_FADE.belowM, LAYER_M, SURFACE_C);
    expect((colder - DEEP_C) / (BOUNDARY_C - DEEP_C)).toBeCloseTo(Math.exp(-1), 6);
  });

  it('mix above the border like the model', () => {
    const warmer = waterTemperature(LAYER_M - WATER_FADE.mixedM, LAYER_M, SURFACE_C);
    const reach = 1 - Math.exp(-LAYER_M / WATER_FADE.mixedM);
    expect((warmer - BOUNDARY_C) / (SURFACE_C - BOUNDARY_C)).toBeCloseTo(
      (1 - Math.exp(-1)) / reach,
      6,
    );
  });
});
