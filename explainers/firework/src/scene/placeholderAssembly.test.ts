import { InstancedMesh, Matrix4, Object3D, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import type { SceneTextures } from '@core/scene/textures';
import {
  ANCHOR_IDS,
  AREA_SHAPE_IDS,
  CAMERA_VIEW_IDS,
  PACKING_IDS,
  PART_IDS,
  REGION_IDS,
} from '../ids';
import type { AssemblyState, CameraView } from '../ids';
import {
  CYCLE_UNITS,
  FUSE,
  MOMENTS,
  REAL_SIZE,
  heightAt,
  pairPlace,
  readShow,
  starList,
} from '../model';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';

const TURN_OVER_S = 2;
const NEAR = 0.05;

function stateAt(phase: number, overrides: Partial<AssemblyState> = {}): AssemblyState {
  const choices = { packing: 'ball', fuse: FUSE.default, air: 'on', ...overrides } as const;
  return {
    phase,
    angle: 'front',
    view: { cut: true, tint: true, labels: true },
    ...choices,
    reading: readShow(phase, choices),
  };
}

function assemblyAt(phase: number, overrides: Partial<AssemblyState> = {}): Assembly {
  const resources = {
    materials: new MaterialLibrary(),
    textures: {} as SceneTextures,
    camera: new Vector3(),
  };
  return runNow(createAssembly(resources, stateAt(phase, overrides)));
}

function shownSets(assembly: Assembly): string[] {
  return ['shell', 'tube', 'sky', 'star'].filter((name) =>
    isShown(assembly.root.getObjectByName(name) ?? new Object3D()),
  );
}

function shownStars(assembly: Assembly, set: 'shell' | 'sky'): number {
  const cloud = assembly.root
    .getObjectByName(set)
    ?.children.find((child) => child instanceof InstancedMesh);
  if (!(cloud instanceof InstancedMesh)) return 0;
  const matrix = new Matrix4();
  return Array.from({ length: cloud.count }).filter((_, index) => {
    cloud.getMatrixAt(index, matrix);
    return matrix.getMaxScaleOnAxis() > 0;
  }).length;
}

let assembly: Assembly;

describe('placeholder assembly', () => {
  beforeEach(() => {
    assembly = assemblyAt(MOMENTS.ballOpen);
  });

  afterEach(() => assembly.dispose());

  it('offers every anchor, label and region in every view', () => {
    CAMERA_VIEW_IDS.forEach((view) =>
      AREA_SHAPE_IDS.forEach((shape) => {
        assembly.show(view, shape);
        ANCHOR_IDS.forEach((id) => expect(assembly.anchor(id)).toBeInstanceOf(Object3D));
        REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
        PART_IDS.forEach((id) => {
          const place = assembly.labelAnchors().get(id)?.getWorldPosition(new Vector3());
          expect(place?.toArray().every(Number.isFinite)).toBe(true);
        });
      }),
    );
  });

  it('shows only the set of the view', () => {
    const sets: Record<CameraView, string[]> = {
      bench: ['shell'],
      tube: ['shell', 'tube'],
      ride: ['shell', 'sky'],
      shore: ['sky'],
      sky: ['sky'],
      skyWide: ['sky'],
      pair: ['shell', 'sky'],
      starPair: ['sky', 'star'],
    };
    assembly.setState(stateAt(15));
    CAMERA_VIEW_IDS.forEach((view) => {
      assembly.show(view, 'wide');
      expect(shownSets(assembly)).toEqual(sets[view]);
    });
  });

  it('flies the shell at its real size and at its real height', () => {
    assembly.show('ride', 'tall');
    assembly.setState(stateAt(15));
    const shell = assembly.root.getObjectByName('shell');
    const clock = readShow(15, stateAt(15)).clock ?? 0;
    expect(shell?.scale.x).toBe(REAL_SIZE);
    expect(assembly.anchor('shell').position.y).toBeCloseTo(heightAt(clock), 6);
    assembly.setState(stateAt(MOMENTS.starsLit));
    expect(shownSets(assembly)).toEqual(['sky']);
  });

  it('hangs the shell beside its burst', () => {
    AREA_SHAPE_IDS.forEach((shape) => {
      assembly.show('pair', shape);
      const [x, y] = pairPlace(shape);
      const { position } = assembly.anchor('shell');
      expect(position.x).toBeCloseTo(x, 6);
      expect(position.y).toBeCloseTo(heightAt(FUSE.default) + y, 6);
    });
  });

  it('draws the shell and the burst from one list for every packing', () => {
    PACKING_IDS.forEach((packing) => {
      assembly.setState(stateAt(MOMENTS.starsLit, { packing }));
      expect(shownStars(assembly, 'sky')).toBe(starList(packing).length);
      expect(shownStars(assembly, 'shell')).toBe(
        starList(packing).filter(({ place, size }) => place[2] <= size / 2).length,
      );
    });
  });

  it('has no star in the sky before the burst and some at the very end', () => {
    assembly.setState(stateAt(15));
    expect(shownStars(assembly, 'sky')).toBe(0);
    assembly.setState(stateAt(CYCLE_UNITS));
    expect(shownStars(assembly, 'sky')).toBeGreaterThan(0);
  });

  it('turns the pattern to its side and then rests', () => {
    assembly.show('pair', 'tall');
    assembly.setState(stateAt(MOMENTS.ballOpen, { packing: 'heart', angle: 'side' }));
    expect(assembly.update(NEAR, 1)).toBe(true);
    for (let waited = 0; waited < TURN_OVER_S; waited += NEAR) assembly.update(NEAR, 1);
    expect(assembly.update(NEAR, 1)).toBe(false);
    expect(assembly.root.getObjectByName('shell')?.rotation.y).toBeCloseTo(Math.PI / 2, 6);
  });

  it('shows the flash only while it has strength', () => {
    const flash = () =>
      assembly.root.getObjectByName('sky')?.children.filter(({ visible }) => visible).length ?? 0;
    assembly.setFlash(0);
    const dark = flash();
    assembly.setFlash(1);
    expect(flash()).toBe(dark + 1);
  });
});
