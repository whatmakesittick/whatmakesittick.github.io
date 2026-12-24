import { Mesh, PointLight, Points, ShaderMaterial, Vector3 } from 'three';
import type { Color, Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { isShown } from '@core/scene/parts';
import { createSceneTextures } from '@core/scene/textures';
import {
  ANCHOR_IDS,
  AREA_SHAPE_IDS,
  CAMERA_VIEW_IDS,
  PACKING_IDS,
  PART_IDS,
  REGION_IDS,
} from '../ids';
import type { AssemblyState, CameraView, PartId } from '../ids';
import {
  CYCLE_UNITS,
  FINALE,
  FUSE,
  MOMENTS,
  MOMENT_STILLS,
  REAL_SIZE,
  heightAt,
  pairPlace,
  readShow,
  starList,
  isFlat,
  finaleShells,
  withFewerShells,
} from '../model';
import type { Assembly } from './assembly';
import { composeFirework } from './fireworkAssembly';
import { FLASH_REST_S, FLASH_RISE_S } from './flashGate';
import { MOST_LIGHTS } from './parts/night';

const CLIMBING = 15;
const EASED_S = 2;
const FRAME_S = 0.05;
const SMALL_MISS_M = 10;
const ONE_BURNS_WHILE_OTHERS_CLIMB_S = 7.5;

let assembly: Assembly;

function stateAt(phase: number, overrides: Partial<AssemblyState> = {}): AssemblyState {
  const choices = { packing: 'ball', fuse: FUSE.default, air: 'on', ...overrides } as const;
  return {
    phase,
    angle: 'front',
    view: { cut: true, tint: true, labels: true },
    finale: null,
    ...choices,
    reading: readShow(phase, choices),
  };
}

function build(phase: number, stillness = false, software = false): Assembly {
  const resources = {
    materials: new MaterialLibrary(),
    textures: createSceneTextures(),
    software,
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

function fireHeat(): number {
  let heat = -1;
  assembly.root.traverse((object) => {
    if (!(object instanceof Mesh) || !(object.material instanceof ShaderMaterial)) return;
    heat = (object.material.uniforms.uHeat?.value as number | undefined) ?? heat;
  });
  return heat;
}

function shownAuras(): number {
  return shownParts().filter(
    (object) =>
      object instanceof Mesh &&
      object.material instanceof ShaderMaterial &&
      'uPicture' in object.material.uniforms &&
      object.renderOrder > 0,
  ).length;
}

function nightLamp(): PointLight {
  const lamp = assembly.root.getObjectByProperty('isPointLight', true);
  if (!(lamp instanceof PointLight)) throw new Error('lamp');
  return lamp;
}

function skyShader(): ShaderMaterial {
  const found: ShaderMaterial[] = [];
  assembly.root.traverse((object) => {
    if (!(object instanceof Mesh) || !(object.material instanceof ShaderMaterial)) return;
    if ('uLights' in object.material.uniforms) found.push(object.material);
  });
  const [first, ...others] = found;
  others.forEach(({ defines }) => expect(defines).toEqual(first.defines));
  return first;
}

function lightsInSky(): number {
  return skyShader().uniforms.uLights.value as number;
}

function lightsAllowed(): number {
  return Number(skyShader().defines.LIGHTS);
}

function hue(color: Color): number {
  return color.getHSL({ h: 0, s: 0, l: 0 }).h;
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
  for (let waited = 0; waited < EASED_S; waited += FRAME_S) assembly.update(FRAME_S);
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
      finale: ['sky'],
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

  it.each(PACKING_IDS)('burns every star of the %s', (packing) => {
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
    expect(assembly.update(FRAME_S)).toBe(true);
    settle();
    expect(assembly.update(FRAME_S)).toBe(false);
    expect(shellGroup().rotation.y).toBeCloseTo(Math.PI / 2, 6);
  });

  it('turns and opens at once for a reader who asked for less motion', () => {
    assembly.dispose();
    assembly = build(0, true);
    assembly.show('pair', 'tall');
    assembly.setState(stateAt(MOMENTS.ballOpen, { angle: 'side' }));
    expect(assembly.update(FRAME_S)).toBe(false);
    expect(shellGroup().rotation.y).toBeCloseTo(Math.PI / 2, 6);
  });

  it.each([true, false])('lights the breaking case slowly and once a second (cut: %s)', (cut) => {
    const view = { cut, tint: true, labels: true };
    const breaking = stateAt(MOMENT_STILLS.caseBreaks, { view });
    assembly.show('ride', 'tall');
    assembly.setState(breaking);
    const heats = Array.from({ length: 8 }, () => {
      assembly.update(FRAME_S);
      return fireHeat();
    });
    heats.reduce((before, heat) => {
      expect(heat - before).toBeLessThanOrEqual(FRAME_S / FLASH_RISE_S + 1e-6);
      return heat;
    }, 0);
    expect(heats.at(-1)).toBeGreaterThan(0.5);
    assembly.setState(stateAt(CLIMBING, { view }));
    assembly.update(FRAME_S);
    expect(fireHeat()).toBe(0);
    assembly.setState(breaking);
    assembly.update(FLASH_REST_S / 2);
    assembly.update(FRAME_S);
    expect(fireHeat()).toBe(0);
  });

  it('keeps the fire low for a reader who asked for less motion', () => {
    assembly.dispose();
    assembly = build(0, true);
    assembly.show('ride', 'tall');
    assembly.setState(stateAt(MOMENT_STILLS.caseBreaks));
    settle();
    expect(fireHeat()).toBeGreaterThan(0.1);
    expect(fireHeat()).toBeLessThanOrEqual(0.4);
  });

  it('shows the flash only while it has strength', () => {
    assembly.show('sky', 'tall');
    assembly.setFlash(0);
    const dark = shownParts().length;
    assembly.setFlash(1);
    expect(shownParts()).toHaveLength(dark + 1);
  });

  it('glows around the stars in the sky but not beside the breaking shell', () => {
    assembly.show('sky', 'tall');
    expect(shownAuras()).toBe(1);
    assembly.show('ride', 'tall');
    expect(shownAuras()).toBe(0);
    assembly.show('sky', 'tall');
    assembly.setState(stateAt(CLIMBING));
    expect(shownAuras()).toBe(0);
  });

  it('draws the finale with the stars of the page and leaves no trace of it', () => {
    assembly.show('pair', 'tall');
    assembly.setState(stateAt(CYCLE_UNITS));
    const before = shownParts().length;
    assembly.setState(stateAt(CYCLE_UNITS, { finale: FINALE.still, packing: 'heart' }));
    assembly.show('finale', 'tall');
    const drawn = finaleShells('heart').filter(({ burstAt }) => burstAt <= FINALE.still);
    const alight = drawn.filter(({ burstAt }) => FINALE.still - burstAt < 2.5);
    alight.forEach(({ packing }) => expect(starCounts()).toContain(starList(packing).length));
    expect(shownAuras()).toBe(1);
    expect(nightLamp().position.y).toBeGreaterThan(100);
    assembly.setState(stateAt(CYCLE_UNITS, { packing: 'ball' }));
    assembly.show('pair', 'tall');
    expect(shownParts()).toHaveLength(before);
    expect(starCounts()).toEqual([starList('ball').length]);
  });

  it('leaves the sky of the finale dark at its end', () => {
    assembly.setState(stateAt(CYCLE_UNITS, { finale: FINALE.seconds }));
    assembly.show('finale', 'tall');
    expect(nightLamp().color.getHSL({ h: 0, s: 0, l: 0 }).l).toBeCloseTo(0);
  });

  it('lights the sky from many shells only while the finale runs', () => {
    assembly.show('pair', 'tall');
    expect(lightsAllowed()).toBe(1);
    assembly.setState(stateAt(CYCLE_UNITS, { finale: ONE_BURNS_WHILE_OTHERS_CLIMB_S }));
    assembly.show('finale', 'tall');
    expect(lightsAllowed()).toBe(MOST_LIGHTS);
    expect(lightsInSky()).toBeGreaterThan(1);
    assembly.setState(stateAt(CYCLE_UNITS));
    assembly.show('pair', 'tall');
    expect(lightsAllowed()).toBe(1);
    expect(lightsInSky()).toBe(1);
  });

  it('puts the one light of a software renderer where the stars of the finale burn', () => {
    assembly.dispose();
    assembly = build(CYCLE_UNITS, false, true);
    const clock = ONE_BURNS_WHILE_OTHERS_CLIMB_S;
    assembly.setState(stateAt(CYCLE_UNITS, { finale: clock }));
    assembly.show('finale', 'tall');
    const fired = withFewerShells(finaleShells('ball')).filter(
      ({ burstAt, fuse }) => burstAt - fuse < clock,
    );
    const alight = fired.filter(({ burstAt }) => burstAt <= clock && clock - burstAt < EASED_S);
    expect(alight).toHaveLength(1);
    expect(fired.filter(({ burstAt }) => burstAt > clock).length).toBeGreaterThan(1);
    const [{ x, z, height }] = alight;
    expect([lightsAllowed(), lightsInSky()]).toEqual([1, 1]);
    const [place] = skyShader().uniforms.uBurst.value as Vector3[];
    expect(Math.hypot(place.x - x, place.z - z)).toBeLessThan(SMALL_MISS_M);
    expect(Math.abs(place.y - height)).toBeLessThan(SMALL_MISS_M);
    expect(nightLamp().position.distanceTo(place)).toBeCloseTo(0, 6);
    expect(shownAuras()).toBe(0);
  });

  it('draws no picture of the burst on a software renderer', () => {
    assembly.dispose();
    assembly = build(MOMENTS.ballOpen, false, true);
    assembly.show('sky', 'tall');
    expect(shownAuras()).toBe(0);
  });

  it('lights the shore from the burst in the colour of the stars', () => {
    assembly.show('shore', 'tall');
    const lamp = nightLamp();
    expect(lamp.position.y).toBeGreaterThan(heightAt(FUSE.default) * 0.9);
    const red = hue(lamp.color);
    assembly.setState(stateAt(MOMENT_STILLS.colourChange + 2));
    expect(Math.abs(hue(lamp.color) - red)).toBeGreaterThan(0.2);
  });

  it('hides a label together with the part it names', () => {
    assembly.show('bench', 'tall');
    expect(isShown(label('sheet'))).toBe(false);
    expect(isShown(label('innerStars'))).toBe(false);
    PACKING_IDS.forEach((packing) => {
      assembly.setState(stateAt(MOMENTS.ballOpen, { packing }));
      expect(isShown(label('sheet'))).toBe(isFlat(packing));
    });
    assembly.setState(stateAt(MOMENTS.ballOpen, { packing: 'double' }));
    expect(isShown(label('innerStars'))).toBe(true);
    assembly.show('starPair', 'tall');
    expect(isShown(label('firstColour'))).toBe(true);
    assembly.setState(stateAt(MOMENTS.lastLight));
    expect(isShown(label('firstColour'))).toBe(false);
  });
});
