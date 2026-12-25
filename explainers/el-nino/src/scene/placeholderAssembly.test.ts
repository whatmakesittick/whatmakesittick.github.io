import { Group, Vector3 } from 'three';
import type { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import type { SceneTextures } from '@core/scene/textures';
import { AREA_SHAPE_IDS, PART_IDS, REGION_IDS } from '../ids';
import type { AssemblyState, Extras, PartId, ViewOptions } from '../ids';
import { readKit } from '../model/kit';
import { readOcean } from '../model/ocean';
import { TRUE_OCEAN_SCALE, lonToX } from '../model/scale';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';

const NO_TEXTURES = {} as SceneTextures;
const PLAIN: Extras = { floats: false, thermometer: false, airLoop: false, kit: false };
const VIEW: ViewOptions = {
  wind: true,
  clouds: true,
  temperature: true,
  trueShape: false,
  labels: true,
};
const FRAME_S = 0.1;
const LONGEST_FLATTEN_FRAMES = 40;

function stateAt(month: number, change: Partial<AssemblyState> = {}): AssemblyState {
  return {
    ocean: readOcean(month, { year: 'el-nino', waves: 'series', wind: null }),
    kit: readKit(month),
    extras: PLAIN,
    view: VIEW,
    ...change,
  };
}

function build(state: AssemblyState, stillness = false): Assembly {
  const materials = new MaterialLibrary();
  const resources = { materials, textures: NO_TEXTURES, software: false, stillness };
  return runNow(createAssembly(resources, state));
}

function anchorOf(assembly: Assembly, id: PartId): Object3D {
  const anchor = assembly.labelAnchors().get(id);
  if (!anchor) throw new Error(`No anchor for ${id}`);
  return anchor;
}

describe('the placeholder assembly', () => {
  it('anchors every part and frames every region', () => {
    const assembly = build(stateAt(0));
    PART_IDS.forEach((id) => expect(anchorOf(assembly, id)).toBeDefined());
    AREA_SHAPE_IDS.forEach((shape) =>
      REGION_IDS.forEach((id) => expect(assembly.region(id, shape).isEmpty()).toBe(false)),
    );
  });

  it('follows the storms and the wave', () => {
    const assembly = build(stateAt(3.1));
    const early = anchorOf(assembly, 'kelvinWave').position.x;
    assembly.setState(stateAt(3.3));
    expect(anchorOf(assembly, 'kelvinWave').position.x).toBeGreaterThan(early);
    const peak = stateAt(10.5);
    assembly.setState(peak);
    expect(anchorOf(assembly, 'stormClouds').position.x).toBeCloseTo(
      lonToX(peak.ocean.storms.lonE),
    );
  });

  it('shows the extras and the wind only when the state asks for them', () => {
    const assembly = build(stateAt(3));
    (['floats', 'thermometer', 'buoys', 'argo', 'satellite', 'airLoop'] as const).forEach((id) =>
      expect(isShown(anchorOf(assembly, id))).toBe(false),
    );
    assembly.setState(
      stateAt(3, { extras: { floats: true, thermometer: true, airLoop: true, kit: true } }),
    );
    expect(isShown(anchorOf(assembly, 'argo'))).toBe(true);
    expect(isShown(anchorOf(assembly, 'airLoop'))).toBe(true);
    assembly.setState(stateAt(3, { view: { ...VIEW, wind: false, clouds: false } }));
    (['tradeWind', 'stormClouds'] as const).forEach((id) =>
      expect(isShown(anchorOf(assembly, id))).toBe(false),
    );
  });

  it('eases to the true shape and then comes to rest', () => {
    const assembly = build(stateAt(0));
    expect(assembly.update(FRAME_S, 1)).toBe(false);
    assembly.setState(stateAt(0, { view: { ...VIEW, trueShape: true } }));
    let frames = 1;
    while (assembly.update(FRAME_S, 1) && frames < LONGEST_FLATTEN_FRAMES) frames += 1;
    expect(frames).toBeLessThan(LONGEST_FLATTEN_FRAMES);
    const scale = new Vector3();
    anchorOf(assembly, 'coldWater').getWorldScale(scale);
    expect(scale.y).toBeCloseTo(TRUE_OCEAN_SCALE);
  });

  it('jumps to the true shape when motion is reduced', () => {
    const assembly = build(stateAt(0), true);
    assembly.setState(stateAt(0, { view: { ...VIEW, trueShape: true } }));
    expect(assembly.update(FRAME_S, 1)).toBe(false);
  });

  it('leaves the scene when it is disposed', () => {
    const scene = new Group();
    const assembly = build(stateAt(0));
    scene.add(assembly.root);
    assembly.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
