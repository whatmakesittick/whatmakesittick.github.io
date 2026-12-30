import { describe, expect, it } from 'vitest';
import type { Inputs, LocalLook } from '../../ids';
import { OPENING, assemblyStateOf } from '../../model';
import { groundUniforms, light, openArc } from './lighting';

const HORIZON: Inputs = { ...OPENING, sight: 'ground', preset: 'ground' };

function readingAt(unit: number) {
  const { ground } = assemblyStateOf(HORIZON, unit);
  if (!ground) throw new Error('not on the ground');
  return ground;
}

function lightAt(unit: number, view: 'horizon' | 'floor' = 'horizon') {
  const uniforms = groundUniforms();
  light(uniforms, readingAt(unit), view);
  return uniforms;
}

const look = (x: number, y: number, ratio: number): LocalLook => ({
  ...readingAt(50).look,
  offset: [x, y],
  separation: Math.hypot(x, y),
  ratio,
});

describe('the open arc of the rim of the Sun', () => {
  it('is the whole rim while the Moon stands beside the Sun', () => {
    expect(openArc(look(2.1, 0, 1.05))).toBe(Math.PI);
  });

  it('shrinks to nothing when the Moon touches the last point of the rim', () => {
    expect(openArc(look(0, 0.9, 1.05))).toBeGreaterThan(openArc(look(0, 0.1, 1.05)));
    expect(openArc(look(0, 0.05, 1.05))).toBeCloseTo(0);
    expect(openArc(look(0, 0.01, 1.05))).toBe(0);
  });
});

describe('the light on the ground', () => {
  it('blinds before the dark, never in it', () => {
    expect(lightAt(22).uGlare.value).toBeGreaterThan(0.5);
    expect(lightAt(50).uGlare.value).toBe(0);
  });

  it('opens the eye and sharpens the shadows as the crescent thins', () => {
    const [day, dusk, dark] = [5, 33, 50].map((unit) => lightAt(unit));
    expect(day.uGain.value).toBeLessThan(dusk.uGain.value);
    expect(dusk.uGain.value).toBeLessThan(dark.uGain.value);
    expect(day.uSoft.value).toBeGreaterThan(dusk.uSoft.value);
  });

  it('turns steely only near the dark', () => {
    expect(lightAt(5).uSteel.value).toBeCloseTo(0, 2);
    expect(lightAt(33).uSteel.value).toBeGreaterThan(0.1);
  });

  it('brightens the floor only for the view of the floor', () => {
    expect(lightAt(22).uDapple.value).toBe(0);
    expect(lightAt(22, 'floor').uDapple.value).toBeGreaterThan(1);
  });
});
