import { InstancedMesh, Matrix4, Mesh } from 'three';
import type { Object3D } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import { PART_IDS, REGION_IDS, STOP_IDS } from '../ids';
import type { AssemblyState, PartId, StopId, ViewOptions } from '../ids';
import { pipeX, regionBox } from '../model/layout';
import { MOMENTS } from '../model/note';
import { speechAt } from '../model/speech';
import { cutX } from './parts/cut';
import { createPipeOrganAssembly } from './pipeOrganAssembly';

const FRAME_SECONDS = 1 / 60;
const MAX_FRAMES = 240;
const WORKING_PARTS: readonly PartId[] = [
  'rollerboard',
  'trackers',
  'pallet',
  'spring',
  'channel',
  'slider',
];

interface Options {
  phase?: number;
  note?: number;
  stops?: readonly StopId[];
  blower?: boolean;
  windMm?: number;
  view?: Partial<ViewOptions>;
  station?: AssemblyState['station'];
  section?: boolean;
}

const DRAWN: readonly StopId[] = ['principal8'];

function stateAt(options: Options = {}): AssemblyState {
  const inputs = {
    phase: options.phase ?? 0,
    note: options.note ?? 48,
    stops: options.stops ?? DRAWN,
    blower: options.blower ?? true,
  };
  return {
    ...inputs,
    ...speechAt(inputs),
    windMm: options.windMm ?? 70,
    view: { sound: false, wind: true, cutaway: true, labels: true, ...options.view },
    station: options.station ?? 'organ',
    section: options.section ?? false,
  };
}

const built: { dispose(): void }[] = [];

function build(options: Options = {}) {
  const resources = { materials: new MaterialLibrary(), textures: createSceneTextures() };
  const assembly = runNow(createPipeOrganAssembly(resources, stateAt(options)));
  built.push(assembly);
  return assembly;
}

type Built = ReturnType<typeof build>;

function shown(assembly: Built, part: PartId): boolean {
  return isShown(assembly.labelAnchors().get(part) as Object3D);
}

function framesToRest(assembly: Built): number {
  let frames = 0;
  while (assembly.update(FRAME_SECONDS, assembly.root.position) && frames < MAX_FRAMES) {
    frames += 1;
  }
  return frames;
}

function poses(assembly: Built): number[] {
  const values: number[] = [];
  const matrix = new Matrix4();
  assembly.root.updateMatrixWorld(true);
  assembly.root.traverse((object) => {
    if (object instanceof InstancedMesh) {
      for (let index = 0; index < object.count; index += 1) {
        object.getMatrixAt(index, matrix);
        values.push(...matrix.elements);
      }
    } else if (object instanceof Mesh) {
      values.push(...object.matrixWorld.elements, object.visible ? 1 : 0);
    }
  });
  return values;
}

afterEach(() => built.splice(0).forEach((assembly) => assembly.dispose()));

describe('pipe organ assembly', () => {
  it('has an anchor for every part and every region', () => {
    const assembly = build();
    expect([...assembly.labelAnchors().keys()].sort()).toEqual([...PART_IDS].sort());
    REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
  });

  it('follows the note with the action region', () => {
    const assembly = build();
    assembly.setState(stateAt({ note: 90 }));
    expect(assembly.region('action').max.x).toBeCloseTo(regionBox('action', 90).x[1]);
  });

  it('shows the teaching models only at their station', () => {
    const assembly = build();
    expect(shown(assembly, 'jet')).toBe(false);
    expect(shown(assembly, 'openPipe')).toBe(false);
    assembly.setState(stateAt({ station: 'mouth' }));
    expect(shown(assembly, 'jet')).toBe(true);
    assembly.setState(stateAt({ station: 'bench' }));
    expect(shown(assembly, 'openPipe')).toBe(true);
    expect(shown(assembly, 'jet')).toBe(false);
  });

  it('hides the working parts with their labels in a closed case', () => {
    const assembly = build();
    WORKING_PARTS.forEach((part) => expect(shown(assembly, part)).toBe(true));
    assembly.setState(stateAt({ view: { cutaway: false } }));
    WORKING_PARTS.forEach((part) => expect(shown(assembly, part)).toBe(false));
    STOP_IDS.forEach((stop) => expect(shown(assembly, stop)).toBe(true));
  });

  it('cuts the chest at the played note only for a section', () => {
    const assembly = build({ section: true });
    expect(cutX('boards')).toBeCloseTo(pipeX(48));
    expect(cutX('rows')).toBeGreaterThan(pipeX(48));
    assembly.setState(stateAt());
    expect(cutX('boards')).toBeGreaterThan(10);
  });

  it('keeps moving only while wind flows or a pipe sounds', () => {
    const assembly = build();
    expect(assembly.update(FRAME_SECONDS, assembly.root.position)).toBe(false);
    assembly.setState(stateAt({ phase: MOMENTS.held }));
    expect(framesToRest(assembly)).toBe(MAX_FRAMES);
    assembly.setState(stateAt({ phase: MOMENTS.held, blower: false }));
    expect(framesToRest(assembly)).toBeLessThan(MAX_FRAMES);
  });

  it('eases a newly drawn stop and then rests', () => {
    const assembly = build();
    assembly.setState(stateAt({ stops: ['principal8', 'trumpet8'] }));
    const frames = framesToRest(assembly);
    expect(frames).toBeGreaterThan(5);
    expect(frames).toBeLessThan(MAX_FRAMES);
  });

  it('draws the same picture for the same scrubber position', () => {
    const assembly = build({ phase: 100 });
    const before = poses(assembly);
    assembly.setState(stateAt({ phase: MOMENTS.held }));
    assembly.setState(stateAt({ phase: 100 }));
    expect(poses(assembly)).toEqual(before);
  });
});
