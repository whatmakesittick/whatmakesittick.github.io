import { Points, Vector3 } from 'three';
import type { Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import { ANCHOR_IDS, AREA_SHAPE_IDS, CAMERA_VIEW_IDS, PART_IDS, REGION_IDS } from '../ids';
import type { AssemblyState, CameraView, PartId } from '../ids';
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
import type { Assembly } from './assembly';
import { composeFirework } from './fireworkAssembly';

const CLIMBING = 15;
const EASED_S = 2;
const FRAME_S = 0.05;

let assembly: Assembly;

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

function build(phase: number, stillness = false): Assembly {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    camera: new Vector3(),
    stillness,
  };
  return runNow(composeFirework(resources, stateAt(phase)));
}

function shownParts(): Object3D[] {
  const shown: Object3D[] = [];
  assembly.root.traverseVisible((object) => shown.push(object));
  return shown;
}

function starCounts(): number[] {
  return shownParts().flatMap((object) => {
    if (!(object instanceof Points) || !object.geometry.hasAttribute('launch')) return [];
    return object.geometry.hasAttribute('slot')
      ? []
      : [object.geometry.getAttribute('launch').count];
  });
}

function label(id: PartId): Object3D {
  const found = assembly.labelAnchors().get(id);
  if (!found) throw new Error(id);
  return found;
}

function shellGroup(): Object3D {
  return label('casing').parent as Object3D;
}

function shownSets(): string[] {
  const sky = assembly.root.getObjectByProperty('isPoints', true)?.parent?.parent;
  const sets = {
    shell: shellGroup(),
    tube: label('tube').parent,
    sky,
    star: assembly.anchor('star'),
  };
  return Object.entries(sets).flatMap(([name, group]) => (group && isShown(group) ? [name] : []));
}

function settle(): void {
  for (let waited = 0; waited < EASED_S; waited += FRAME_S) assembly.update(FRAME_S, 1);
}

describe('firework assembly', () => {
  beforeEach(() => {
    assembly = build(MOMENTS.ballOpen);
  });

  afterEach(() => assembly.dispose());

  it('offers every anchor, label and region in every view', () => {
    CAMERA_VIEW_IDS.forEach((view) =>
      AREA_SHAPE_IDS.forEach((shape) => {
        assembly.show(view, shape);
        ANCHOR_IDS.forEach((id) => {
          const place = assembly.anchor(id).getWorldPosition(new Vector3());
          expect(place.toArray().every(Number.isFinite)).toBe(true);
        });
        REGION_IDS.forEach((id) => expect(assembly.region(id).isEmpty()).toBe(false));
        PART_IDS.forEach((id) => {
          const place = label(id).getWorldPosition(new Vector3());
          expect(place.toArray().every(Number.isFinite)).toBe(true);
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
    assembly.setState(stateAt(CLIMBING));
    CAMERA_VIEW_IDS.forEach((view) => {
      assembly.show(view, 'wide');
      expect(shownSets()).toEqual(sets[view]);
    });
  });

  it('flies the shell at its real size and height until it breaks', () => {
    assembly.show('ride', 'tall');
    assembly.setState(stateAt(CLIMBING));
    const clock = stateAt(CLIMBING).reading.clock ?? 0;
    expect(shellGroup().scale.x).toBe(REAL_SIZE);
    expect(assembly.anchor('shell').position.y).toBeCloseTo(heightAt(clock), 6);
    assembly.setState(stateAt(MOMENTS.starsLit));
    expect(shownSets()).toEqual(['sky']);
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

  it.each(['ball', 'double', 'ring', 'heart'] as const)('burns every star of the %s', (packing) => {
    assembly.show('sky', 'tall');
    assembly.setState(stateAt(MOMENTS.starsLit, { packing }));
    expect(starCounts()).toEqual([starList(packing).length]);
  });

  it('has no star in the sky before the burst and still some in the last frame', () => {
    assembly.show('sky', 'tall');
    assembly.setState(stateAt(CLIMBING));
    expect(starCounts()).toEqual([]);
    assembly.setState(stateAt(CYCLE_UNITS));
    expect(starCounts()).toEqual([starList('ball').length]);
  });

  it('compares with the ball in air only in the wide view without air', () => {
    assembly.setState(stateAt(MOMENTS.ballOpen, { air: 'off' }));
    assembly.show('skyWide', 'tall');
    expect(starCounts()).toHaveLength(2);
    assembly.show('sky', 'tall');
    expect(starCounts()).toHaveLength(1);
  });

  it('turns the shell to its side and then rests', () => {
    assembly.show('pair', 'tall');
    assembly.setState(stateAt(MOMENTS.ballOpen, { packing: 'heart', angle: 'side' }));
    expect(assembly.update(FRAME_S, 1)).toBe(true);
    settle();
    expect(assembly.update(FRAME_S, 1)).toBe(false);
    expect(shellGroup().rotation.y).toBeCloseTo(Math.PI / 2, 6);
  });

  it('turns and opens at once for a reader who asked for less motion', () => {
    assembly.dispose();
    assembly = build(0, true);
    assembly.show('pair', 'tall');
    assembly.setState(stateAt(MOMENTS.ballOpen, { angle: 'side' }));
    expect(assembly.update(FRAME_S, 1)).toBe(false);
    expect(shellGroup().rotation.y).toBeCloseTo(Math.PI / 2, 6);
  });

  it('shows the flash only while it has strength', () => {
    assembly.show('sky', 'tall');
    assembly.setFlash(0);
    const dark = shownParts().length;
    assembly.setFlash(1);
    expect(shownParts()).toHaveLength(dark + 1);
  });

  it('hides a label together with the part it names', () => {
    assembly.show('bench', 'tall');
    expect(isShown(label('sheet'))).toBe(false);
    expect(isShown(label('innerStars'))).toBe(false);
    assembly.setState(stateAt(MOMENTS.ballOpen, { packing: 'heart' }));
    expect(isShown(label('sheet'))).toBe(true);
    assembly.setState(stateAt(MOMENTS.ballOpen, { packing: 'double' }));
    expect(isShown(label('innerStars'))).toBe(true);
    assembly.show('starPair', 'tall');
    expect(isShown(label('firstColour'))).toBe(true);
    assembly.setState(stateAt(MOMENTS.lastLight));
    expect(isShown(label('firstColour'))).toBe(false);
  });
});
