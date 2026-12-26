import type { InstancedBufferAttribute, ShaderMaterial, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { OceanChoices } from '../../ids';
import { readOcean } from '../../model/ocean';
import { sampleAt, xToLon } from '../../model/scale';
import { SettlingOcean } from '../drawnOcean';
import type { DrawnOcean } from '../drawnOcean';
import type { PartContext } from './context';
import { OceanFields } from './fields';
import { buildWind } from './wind';
import type { Wind } from './wind';

const STEP_S = 0.02;
const FAR_STEP = 1;

function contextOf(): PartContext {
  const tracker = new ResourceTracker();
  return {
    materials: new MaterialLibrary() as PartContext['materials'],
    textures: {} as SceneTextures,
    software: false,
    stillness: false,
    tracker,
    fields: new OceanFields(tracker),
  };
}

function oceanAt(month: number, choices: OceanChoices): DrawnOcean {
  return new SettlingOcean(readOcean(month, choices), true).drawn;
}

function placesOf({ mesh }: Wind): number[] {
  const ribbons = mesh.geometry.getAttribute('aRibbon') as InstancedBufferAttribute;
  return Array.from({ length: ribbons.count }, (_, index) => ribbons.getX(index));
}

function steps(wind: Wind, ocean: DrawnOcean): { wind: number; step: number }[] {
  const before = placesOf(wind);
  wind.update(STEP_S, ocean);
  return placesOf(wind).flatMap((x, index) => {
    const step = x - before[index];
    const here = sampleAt(ocean.windMs, xToLon(before[index]));
    return Math.abs(step) < FAR_STEP && Math.abs(here) > 0.5 ? [{ wind: here, step }] : [];
  });
}

const RUNS: readonly (readonly [string, number, OceanChoices])[] = [
  ['the event', 11, { year: 'el-nino', waves: 'series', wind: null }],
  ['a normal year', 0.5, { year: 'normal', waves: 'series', wind: null }],
  ['La Nina', 10.5, { year: 'la-nina', waves: 'series', wind: null }],
  ['one wave', 2.25, { year: 'el-nino', waves: 'one', wind: null }],
  ['a chosen wind', 0.5, { year: 'normal', waves: 'series', wind: 7 }],
];

describe('the wind ribbons', () => {
  it.each(RUNS)('move with the wind in %s', (_, month, choices) => {
    const ocean = oceanAt(month, choices);
    const wind = buildWind(contextOf(), 'tradeWind');
    wind.set(ocean);
    const moves = steps(wind, ocean);
    expect(moves.length).toBeGreaterThan(10);
    moves.forEach(({ wind: here, step }) => expect(Math.sign(step)).toBe(Math.sign(here)));
  });

  it('blow east in a burst and only there', () => {
    const ocean = oceanAt(2.25, { year: 'el-nino', waves: 'series', wind: null });
    const burst = buildWind(contextOf(), 'windBurst');
    burst.set(ocean);
    for (let step = 0; step < 100; step += 1) burst.update(STEP_S, ocean);
    const moves = steps(burst, ocean);
    expect(moves.length).toBeGreaterThan(8);
    moves.forEach(({ step }) => expect(step).toBeGreaterThan(0));
    const material = (burst.mesh as Mesh<Mesh['geometry'], ShaderMaterial>).material;
    expect((material.uniforms.uPlan.value as { z: number }).z).toBeGreaterThan(0.9);
  });

  it('never gathers the ribbons of a burst at its end', () => {
    const ocean = oceanAt(2.25, { year: 'el-nino', waves: 'series', wind: null });
    const burst = buildWind(contextOf(), 'windBurst');
    burst.set(ocean);
    for (let step = 0; step < 300; step += 1) burst.update(STEP_S, ocean);
    const places = placesOf(burst);
    const end = Math.max(...places);
    expect(places.filter((x) => end - x < 0.05).length).toBeLessThan(places.length / 3);
  });

  it('light up only while the rest of the scene is dimmed', () => {
    const context = contextOf();
    const { mesh } = buildWind(context, 'tradeWind');
    const spot = () => {
      mesh.onBeforeRender(...([] as unknown as Parameters<Mesh['onBeforeRender']>));
      return (mesh.material as ShaderMaterial).uniforms.uSpot.value as number;
    };
    expect(spot()).toBe(0);
    context.materials.setEmphasis('seaSurface', 0);
    expect(spot()).toBe(1);
    context.materials.setEmphasis('tradeWind', 0);
    expect(spot()).toBe(0);
  });
});
