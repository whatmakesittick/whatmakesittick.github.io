import { InstancedMesh, Mesh, Scene, Vector3 } from 'three';
import type {
  BufferGeometry,
  InstancedBufferGeometry,
  Object3D,
  Vector4,
  ShaderMaterial,
} from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import { AREA_SHAPE_IDS, PART_IDS, REGION_IDS } from '../ids';
import type { AssemblyState, Extras, OceanChoices, PartId, ViewOptions } from '../ids';
import { readKit } from '../model/kit';
import { readOcean } from '../model/ocean';
import { TRUE_OCEAN_SCALE, TRUE_SKY_SCALE, depthToY, lonToX, sampleAt } from '../model/scale';
import type { Assembly } from './assembly';
import { composeElNino } from './elNinoAssembly';

const PLAIN: Extras = { floats: false, thermometer: false, airLoop: false, kit: false };
const EVERYTHING: Extras = { floats: true, thermometer: true, airLoop: true, kit: true };
const VIEW: ViewOptions = {
  wind: true,
  clouds: true,
  temperature: true,
  trueShape: false,
  labels: true,
};
const EVENT: OceanChoices = { year: 'el-nino', waves: 'series', wind: null };
const FRAME_S = 0.05;
const BLEND_S = 0.9;
const FLATTEN_S = 2.2;
const DISTANCE = 40;
const SMALL_THINGS: readonly PartId[] = [
  'tradeWind',
  'airLoop',
  'floats',
  'thermometer',
  'anchoveta',
  'upwelling',
  'buoys',
  'argo',
  'satellite',
];

let assembly: Assembly;

function stateAt(
  month: number,
  change: Partial<Omit<AssemblyState, 'ocean'>> = {},
  choices: Partial<OceanChoices> = {},
): AssemblyState {
  return {
    ocean: readOcean(month, { ...EVENT, ...choices }),
    kit: readKit(month),
    extras: PLAIN,
    view: VIEW,
    ...change,
  };
}

function build(state: AssemblyState, { stillness = false, software = false } = {}): void {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software,
    stillness,
  };
  assembly = runNow(composeElNino(resources, state));
}

function run(seconds: number): boolean {
  let isMoving = false;
  for (let time = 0; time < seconds; time += FRAME_S) {
    isMoving = assembly.update(FRAME_S, DISTANCE);
  }
  return isMoving;
}

function anchorOf(id: PartId): Object3D {
  const anchor = assembly.labelAnchors().get(id);
  if (!anchor) throw new Error(`No anchor for ${id}`);
  return anchor;
}

function placeOf(id: PartId): Vector3 {
  return anchorOf(id).getWorldPosition(new Vector3());
}

function shownIds(): PartId[] {
  return PART_IDS.filter((id) => isShown(anchorOf(id)));
}

function meshNamed(name: string): Mesh<BufferGeometry, ShaderMaterial> {
  const meshes = assembly.root.getObjectsByProperty('name', name);
  const mesh = meshes.find((object) => object instanceof Mesh);
  if (!(mesh instanceof Mesh)) throw new Error(`No mesh ${name}`);
  return mesh as Mesh<BufferGeometry, ShaderMaterial>;
}

function instancesOf(name: string): number {
  return (meshNamed(name).geometry as InstancedBufferGeometry).instanceCount;
}

function flash(): number {
  return (meshNamed('clouds').material.uniforms.uFlash.value as Vector4).w;
}

afterEach(() => assembly.dispose());

describe('the El Nino assembly', () => {
  it('gives every part a finite anchor and every region a box', () => {
    build(stateAt(3.1, { extras: EVERYTHING }));
    PART_IDS.forEach((id) => {
      expect(
        placeOf(id)
          .toArray()
          .every((value) => Number.isFinite(value)),
      ).toBe(true);
    });
    AREA_SHAPE_IDS.forEach((shape) =>
      REGION_IDS.forEach((id) => expect(assembly.region(id, shape).isEmpty()).toBe(false)),
    );
  });

  it('shows an extra only when the state asks for it', () => {
    const extras: readonly PartId[] = [
      'floats',
      'thermometer',
      'airLoop',
      'buoys',
      'argo',
      'satellite',
    ];
    build(stateAt(3));
    extras.forEach((id) => expect(shownIds()).not.toContain(id));
    assembly.setState(stateAt(3, { extras: EVERYTHING }));
    extras.forEach((id) => expect(shownIds()).toContain(id));
  });

  it('hides the wind and the storms with their switches', () => {
    build(stateAt(2.25, { extras: EVERYTHING }));
    expect(shownIds()).toEqual(expect.arrayContaining(['tradeWind', 'windBurst', 'airLoop']));
    assembly.setState(stateAt(2.25, { view: { ...VIEW, wind: false, clouds: false } }));
    (['tradeWind', 'windBurst', 'airLoop', 'stormClouds'] as const).forEach((id) =>
      expect(shownIds()).not.toContain(id),
    );
  });

  it('names the trade winds only while they blow', () => {
    build(stateAt(0.5, {}, { wind: 0 }));
    expect(shownIds()).not.toContain('tradeWind');
    assembly.setState(stateAt(0.5, {}, { wind: 1 }));
    run(BLEND_S * 2);
    expect(shownIds()).toContain('tradeWind');
  });

  it('shows a burst and a wave only while there is one', () => {
    build(stateAt(0.5, {}, { year: 'normal' }));
    expect(shownIds()).not.toContain('windBurst');
    expect(shownIds()).not.toContain('kelvinWave');
    assembly.setState(stateAt(3.35));
    run(BLEND_S * 2);
    expect(shownIds()).toEqual(expect.arrayContaining(['windBurst', 'kelvinWave']));
  });

  it('puts the state on screen at once when the reader scrubs', () => {
    build(stateAt(10));
    const next = stateAt(10.5);
    assembly.setState(next);
    expect(placeOf('thermocline').y).toBeCloseTo(depthToY(sampleAt(next.ocean.depthM, 205)), 1);
    expect(assembly.update(FRAME_S, DISTANCE)).toBe(true);
    const storms = placeOf('stormClouds').x;
    expect(Math.abs(storms - lonToX(next.ocean.storms.lonE))).toBeLessThan(2);
  });

  it('moves the storms east in the event and the wave with its pulse', () => {
    build(stateAt(0.5));
    const home = placeOf('stormClouds').x;
    assembly.setState(stateAt(3.1));
    run(BLEND_S * 2);
    const early = placeOf('kelvinWave').x;
    assembly.setState(stateAt(3.3));
    expect(placeOf('kelvinWave').x).toBeGreaterThan(early);
    assembly.setState(stateAt(11));
    run(BLEND_S * 2);
    expect(placeOf('stormClouds').x).toBeGreaterThan(home + 6);
  });

  it('settles over the blend time when the year changes', () => {
    build(stateAt(10.5));
    const from = placeOf('thermocline').y;
    const next = stateAt(10.5, {}, { year: 'la-nina' });
    assembly.setState(next);
    expect(placeOf('thermocline').y).toBeCloseTo(from, 5);
    run(BLEND_S / 2);
    const half = placeOf('thermocline').y;
    run(BLEND_S / 2 + FRAME_S * 2);
    const settled = placeOf('thermocline').y;
    expect(half).toBeGreaterThan(from);
    expect(settled).toBeGreaterThan(half);
    run(1);
    expect(placeOf('thermocline').y).toBeCloseTo(settled, 5);
  });

  it('flattens to the true shape, hides the small things first and comes to rest', () => {
    build(stateAt(0.5, { extras: EVERYTHING }));
    assembly.setState(stateAt(0.5, { extras: EVERYTHING, view: { ...VIEW, trueShape: true } }));
    run(FLATTEN_S * 0.4);
    SMALL_THINGS.forEach((id) => expect(shownIds()).not.toContain(id));
    expect(shownIds()).toContain('wholeOcean');
    expect(run(FLATTEN_S)).toBe(false);
    const scale = new Vector3();
    expect(anchorOf('coldWater').getWorldScale(scale).y).toBeCloseTo(TRUE_OCEAN_SCALE);
    expect(anchorOf('stormClouds').getWorldScale(scale).y).toBeCloseTo(TRUE_SKY_SCALE);
    assembly.setState(stateAt(0.5, { extras: EVERYTHING }));
    expect(run(FLATTEN_S + FRAME_S)).toBe(true);
    expect(anchorOf('coldWater').getWorldScale(scale).y).toBeCloseTo(1);
    SMALL_THINGS.forEach((id) => expect(shownIds()).toContain(id));
  });

  it('flashes softly and rests between two flashes', () => {
    build(stateAt(11));
    const lit: boolean[] = [];
    let largestStep = 0;
    let before = flash();
    for (let time = 0; time < 40; time += FRAME_S) {
      assembly.update(FRAME_S, DISTANCE);
      largestStep = Math.max(largestStep, Math.abs(flash() - before));
      before = flash();
      lit.push(before > 0);
    }
    const starts = lit.flatMap((isLit, frame) => (isLit && !lit[frame - 1] ? [frame] : []));
    const gaps = starts.slice(1).map((frame, index) => (frame - starts[index]) * FRAME_S);
    expect(starts.length).toBeGreaterThan(3);
    expect(Math.min(...gaps)).toBeGreaterThan(3);
    expect(largestStep).toBeLessThan(0.5);
  });

  it('stands still without easing or lightning when motion is reduced', () => {
    build(stateAt(10.5), { stillness: true });
    const next = stateAt(10.5, { view: { ...VIEW, trueShape: true } }, { year: 'la-nina' });
    assembly.setState(next);
    expect(assembly.update(FRAME_S, DISTANCE)).toBe(false);
    expect(run(10)).toBe(false);
    expect(flash()).toBe(0);
    expect(anchorOf('coldWater').getWorldScale(new Vector3()).y).toBeCloseTo(TRUE_OCEAN_SCALE);
  });

  it('draws less in software', () => {
    build(stateAt(0.5));
    const full = { puffs: instancesOf('clouds'), drops: instancesOf('rain') };
    assembly.dispose();
    build(stateAt(0.5), { software: true });
    expect(instancesOf('clouds')).toBeLessThan(full.puffs * 0.7);
    expect(instancesOf('rain')).toBeLessThan(full.drops * 0.7);
  });

  it('keeps the floats near home while a wave passes', () => {
    build(stateAt(2.3, { extras: EVERYTHING }));
    const wave = placeOf('kelvinWave').x;
    const float = placeOf('floats').x;
    [3, 3.6, 4.2].forEach((month) => assembly.setState(stateAt(month, { extras: EVERYTHING })));
    expect(placeOf('kelvinWave').x - wave).toBeGreaterThan(8);
    expect(Math.abs(placeOf('floats').x - float)).toBeLessThan(1.2);
  });

  it('does not depend on a reading that is reused after it was handed over', () => {
    build(stateAt(3.1));
    const next = stateAt(3.2);
    assembly.setState(next);
    const wave = placeOf('kelvinWave').x;
    next.ocean.pulses.length = 0;
    next.ocean.depthM.fill(0);
    assembly.update(FRAME_S, DISTANCE);
    expect(placeOf('kelvinWave').x).toBeCloseTo(wave, 5);
    expect(anchorOf('kelvinWave').visible).toBe(true);
    expect(placeOf('thermocline').y).toBeLessThan(-1);
  });

  it('keeps the satellite label with the satellite', () => {
    build(stateAt(13, { extras: EVERYTHING }));
    const body = assembly.root.getObjectByName('satellite');
    expect(body).toBeDefined();
    expect(placeOf('satellite').distanceTo(body?.position ?? new Vector3())).toBeLessThan(0.01);
  });

  it('compiles what is hidden and puts it back', () => {
    build(stateAt(0.5));
    const before = shownIds();
    const compile = vi.fn();
    assembly.warmUp(compile);
    expect(compile).toHaveBeenCalled();
    expect(shownIds()).toEqual(before);
  });

  it('frees everything and leaves the scene when it is disposed', () => {
    build(stateAt(0.5));
    const scene = new Scene();
    scene.add(assembly.root);
    const freed = vi.fn();
    const geometries = new Set<BufferGeometry>();
    assembly.root.traverse((object) => {
      if (object instanceof Mesh || object instanceof InstancedMesh) {
        geometries.add((object as Mesh).geometry);
      }
    });
    geometries.forEach((geometry) => geometry.addEventListener('dispose', freed));
    assembly.dispose();
    expect(freed).toHaveBeenCalledTimes(geometries.size);
    expect(scene.children).toHaveLength(0);
  });
});
